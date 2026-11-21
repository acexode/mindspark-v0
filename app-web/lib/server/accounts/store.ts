import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

/**
 * Local accounts. An account is an email and a password hash that points at a profile (the profile store's session id), so
 * a student can log back in to the same progress on this laptop. File-backed like the profile store, behind the same kind
 * of narrow interface, so swapping in a real auth provider later touches only this file.
 *
 * Passwords are hashed with scrypt and a per-account salt; they are never stored or logged in plain text.
 */
const DATA_DIR = path.join(process.cwd(), ".dev-data");
const DATA_FILE = path.join(DATA_DIR, "accounts.json");

export interface Account {
  /** The profile store's session id: what the session cookie holds once this account is logged in. */
  profileId: string;
  name: string;
  email: string;
  /** `salt:hash`, both hex. */
  passwordHash: string;
  createdAt: string;
}

type AccountStore = Record<string, Account>;

function readAll(): AccountStore {
  if (!existsSync(DATA_FILE)) return {};
  try {
    return JSON.parse(readFileSync(DATA_FILE, "utf-8")) as AccountStore;
  } catch {
    return {};
  }
}

function writeAll(store: AccountStore): void {
  if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(DATA_FILE, `${JSON.stringify(store, null, 2)}\n`, { mode: 0o600 });
}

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

export function findAccount(email: string): Account | null {
  return readAll()[email] ?? null;
}

export function accountForProfile(profileId: string): Account | null {
  return Object.values(readAll()).find((account) => account.profileId === profileId) ?? null;
}

export function createAccount(input: { email: string; name: string; password: string; profileId: string }): { ok: true } | { ok: false; reason: "exists" } {
  const store = readAll();
  if (store[input.email]) return { ok: false, reason: "exists" };
  store[input.email] = {
    profileId: input.profileId,
    name: input.name,
    email: input.email,
    passwordHash: hashPassword(input.password),
    createdAt: new Date().toISOString(),
  };
  writeAll(store);
  return { ok: true };
}

/** Checks a password and always does the hashing work, so a missing account takes as long as a wrong password. */
export function checkLogin(email: string, password: string): Account | null {
  const account = findAccount(email);
  const ok = verifyPassword(password, account?.passwordHash ?? DUMMY_HASH);
  return account && ok ? account : null;
}
