import { randomBytes } from "node:crypto";
import { deriveKey, MAX_PASSPHRASE_PARAMS, type PassphraseParams } from "@/lib/server/secrets/passphrase";
import type { CopyLock } from "../settings";

/**
 * A password on safety copies. The nightly copy is made with nobody there to type it, so the server keeps the key the
 * password makes, never the password. That protects what leaves the computer (a memory stick on a bus), which is what a
 * password is for here: somebody who can read this computer's own files has the database itself.
 */
export const LOCK_PARAMS: PassphraseParams = { N: 2 ** 16, r: 8, p: 2 };

export async function lockFrom(password: string): Promise<CopyLock> {
  const salt = randomBytes(16);
  return { ...LOCK_PARAMS, salt: salt.toString("base64url"), key: (await deriveKey(password, salt, LOCK_PARAMS)).toString("base64url") };
}

/** The key for a copy, from the password and what the copy says about how it was locked. Null if that is not sensible. */
export async function keyFor(password: string, { N, r, p, salt }: Omit<CopyLock, "key">): Promise<Buffer | null> {
  const max = MAX_PASSPHRASE_PARAMS;
  if (!(N > 1 && N <= max.N && r > 0 && r <= max.r && p > 0 && p <= max.p) || (N & (N - 1)) !== 0) return null;
  return deriveKey(password, Buffer.from(salt, "base64url"), { N, r, p });
}
