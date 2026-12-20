import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { byMode } from "@/lib/server/db/by-mode";
import { getDb } from "@/lib/server/db/client";
import { fileDataDir } from "@/lib/server/db/config";
import { createDbAccountRepo, createFileAccountRepo, type Account } from "./account-repo";

export type { Account } from "./account-repo";

/**
 * Local accounts. An account is an email and a password hash that points at a profile (the profile store's session id), so
 * a student can log back in to the same progress. Stored in `.dev-data/accounts.json` by default or in the database
 * (`MINDSPARK_STORE=db`), behind this narrow interface, so swapping in real auth later touches only this module.
 *
 * Passwords are hashed with scrypt and a per-account salt; they are never stored or logged in plain text.
 */
const repo = byMode({
  file: () => createFileAccountRepo(fileDataDir),
  db: () => createDbAccountRepo(getDb),
});

const DUMMY_HASH = `${"00".repeat(16)}:${"00".repeat(64)}`;

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${scryptSync(password, salt, 64).toString("hex")}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [saltHex, hashHex] = stored.split(":");
  if (!saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = scryptSync(password, Buffer.from(saltHex, "hex"), expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function findAccount(email: string): Promise<Account | null> {
  return repo().findByEmail(email);
}

export function accountForProfile(profileId: string): Promise<Account | null> {
  return repo().findByProfileId(profileId);
}

export async function createAccount(input: { email: string; name: string; password: string; profileId: string }): Promise<{ ok: true } | { ok: false; reason: "exists" }> {
  if (await repo().findByEmail(input.email)) return { ok: false, reason: "exists" };
  const inserted = await repo().insert({
    profileId: input.profileId,
    name: input.name,
    email: input.email,
    passwordHash: hashPassword(input.password),
    createdAt: new Date().toISOString(),
  });
  return inserted ? { ok: true } : { ok: false, reason: "exists" };
}

/** Checks a password and always does the hashing work, so a missing account takes as long as a wrong password. */
export async function checkLogin(email: string, password: string): Promise<Account | null> {
  const account = await findAccount(email);
  const ok = verifyPassword(password, account?.passwordHash ?? DUMMY_HASH);
  return account && ok ? account : null;
}
