import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { getDb, type Db } from "@/lib/server/db/client";
import { dbTarget, fileDataDir } from "@/lib/server/db/config";
import { createMindsparkAuth, type MindsparkAuth } from "./better-auth";

/**
 * The secret that signs session cookies. Hosted: `BETTER_AUTH_SECRET` must be set (every instance needs the same one).
 * Hub and desktop: if it is not set, one is made on first use and kept in `<data dir>/auth-secret`, so the app still
 * starts with no setup. Losing that file only signs everyone out.
 */
export function authSecret(): string {
  const fromEnv = process.env.BETTER_AUTH_SECRET?.trim();
  if (fromEnv) return fromEnv;
  if (dbTarget().driver === "neon") throw new Error("Set BETTER_AUTH_SECRET (32+ random characters) before hosting.");
  const file = path.join(fileDataDir(), "auth-secret");
  if (existsSync(file)) {
    const saved = readFileSync(file, "utf-8").trim();
    if (saved.length >= 32) return saved;
  }
  const secret = randomBytes(32).toString("base64url");
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${secret}\n`, { mode: 0o600 });
  return secret;
}

/** One Better Auth per database handle (rebuilt if the handle changes, as it does between test suites). */
const globalKey = Symbol.for("mindspark.auth");
type GlobalWithAuth = typeof globalThis & { [globalKey]?: { db: Db; auth: MindsparkAuth } };

export async function getAuth(): Promise<MindsparkAuth> {
  const db = await getDb();
  const holder = globalThis as GlobalWithAuth;
  const cached = holder[globalKey];
  if (cached && cached.db === db) return cached.auth;
  const auth = createMindsparkAuth(db, authSecret());
  holder[globalKey] = { db, auth };
  return auth;
}
