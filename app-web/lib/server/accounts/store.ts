import type { AccountRole, SignInKind } from "@/lib/domain/auth/validation";
import { fileDataDir } from "@/lib/server/db/config";
import { DUMMY_HASH, hashPassword, needsRehash, verifyPassword } from "@/lib/server/auth/password";
import { createFileAccountRepo, type Account } from "./account-repo";

export type { Account } from "./account-repo";

/**
 * Local accounts for file mode (`MINDSPARK_STORE=file`, the default for `npm run dev`). Only lib/server/auth calls this;
 * pages ask lib/server/auth. Passwords are hashed with scrypt and a per-account salt and never stored in plain text.
 */
const repo = () => createFileAccountRepo(fileDataDir);

export function findAccount(kind: SignInKind, identifier: string): Promise<Account | null> {
  return kind === "email" ? repo().findByEmail(identifier) : repo().findByUsername(identifier);
}

export function accountForProfile(profileId: string): Promise<Account | null> {
  return repo().findByProfileId(profileId);
}

export async function createAccount(input: {
  kind: SignInKind;
  identifier: string;
  name: string;
  password: string;
  profileId: string;
  role?: AccountRole;
  temporaryPassword?: boolean;
}): Promise<{ ok: true } | { ok: false; reason: "exists" }> {
  if (await findAccount(input.kind, input.identifier)) return { ok: false, reason: "exists" };
  const inserted = await repo().insert({
    profileId: input.profileId,
    name: input.name,
    ...(input.kind === "email" ? { email: input.identifier } : { username: input.identifier }),
    ...(input.role && input.role !== "student" ? { role: input.role } : {}),
    ...(input.temporaryPassword ? { temporaryPassword: true as const } : {}),
    passwordHash: await hashPassword(input.password),
    createdAt: new Date().toISOString(),
  });
  return inserted ? { ok: true } : { ok: false, reason: "exists" };
}

/** Checks the password of the account for this profile (before deleting it). Always does the hashing work. */
export async function checkProfilePassword(profileId: string, password: string): Promise<boolean> {
  const account = await accountForProfile(profileId);
  const ok = await verifyPassword(password, account?.passwordHash ?? DUMMY_HASH);
  return Boolean(account) && ok;
}

export async function setPassword(profileId: string, password: string, temporary: boolean): Promise<boolean> {
  return repo().setPassword(profileId, await hashPassword(password), temporary);
}

export function removeAccount(profileId: string): Promise<void> {
  return repo().remove(profileId);
}

/**
 * Checks a password and always does the hashing work, so a missing account takes as long as a wrong password. A good
 * password on an old-format hash is re-hashed at today's cost.
 */
export async function checkLogin(kind: SignInKind, identifier: string, password: string): Promise<Account | null> {
  const account = await findAccount(kind, identifier);
  const ok = await verifyPassword(password, account?.passwordHash ?? DUMMY_HASH);
  if (!account || !ok) return null;
  // An older, cheaper hash is replaced now, while the password is at hand.
  if (needsRehash(account.passwordHash)) await repo().setPasswordHash(account.profileId, await hashPassword(password));
  return account;
}
