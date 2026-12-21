import { randomBytes, scryptSync } from "node:crypto";

/** A password hash in the format used before the parameters were stored: `salt:hash`, N=2^14, r=8, p=1. */
export function legacyHash(password: string): string {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${scryptSync(password, salt, 64, { N: 2 ** 14, r: 8, p: 1 }).toString("hex")}`;
}
