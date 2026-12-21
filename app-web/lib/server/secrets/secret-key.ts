import { hkdfSync, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { dbTarget, fileDataDir } from "@/lib/server/db/config";

/**
 * The key that encrypts secrets we keep for students (their own online-tutor API keys) at rest.
 *
 * Hosted: set `MINDSPARK_SECRET_KEY` (32+ random characters, e.g. `openssl rand -base64 32`), the same on every
 * instance, and keep it: losing it makes stored tutor keys unreadable (students would enter them again). It must not be
 * the same value as BETTER_AUTH_SECRET. Development, hub and desktop: if it is unset, one is made on first use and kept
 * in `<data dir>/secret-key` (gitignored with the rest of `.dev-data/`), so local use needs no setup.
 *
 * Each use gets its own 256-bit key, derived with HKDF-SHA256 and a purpose label, so the one variable can serve more
 * than one kind of secret without them sharing a key.
 */
export const SECRET_KEY_ENV = "MINDSPARK_SECRET_KEY";
const MIN_LENGTH = 32;

function masterSecret(): string {
  const fromEnv = process.env[SECRET_KEY_ENV]?.trim();
  if (fromEnv) {
    if (fromEnv.length < MIN_LENGTH) throw new Error(`${SECRET_KEY_ENV} must be at least ${MIN_LENGTH} characters.`);
    return fromEnv;
  }
  if (dbTarget().driver === "neon") throw new Error(`Set ${SECRET_KEY_ENV} (32+ random characters) before hosting.`);
  const file = path.join(fileDataDir(), "secret-key");
  if (existsSync(file)) {
    const saved = readFileSync(file, "utf-8").trim();
    if (saved.length >= MIN_LENGTH) return saved;
  }
  const secret = randomBytes(32).toString("base64url");
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${secret}\n`, { mode: 0o600 });
  return secret;
}

/** A 32-byte key for one purpose, e.g. "tutor-keys/v1". */
export function derivedKey(purpose: string): Buffer {
  return Buffer.from(hkdfSync("sha256", masterSecret(), "mindspark", purpose, 32));
}
