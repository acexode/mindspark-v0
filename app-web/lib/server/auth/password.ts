import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";

/**
 * Password hashing for both store modes: scrypt (N=16384, r=8, p=1, 64-byte key) with a 16-byte random salt, stored
 * as `salt:hash` in hex. This is the format the local accounts file has always used, and Better Auth is configured to
 * use these functions too, so an account imported from `.dev-data/accounts.json` keeps its password unchanged.
 *
 * Async on purpose: scrypt takes tens of milliseconds and must not block other students' requests on a shared server.
 */
const KEY_LENGTH = 64;

function scrypt(password: string, salt: Buffer, length: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    // No Unicode normalisation: existing hashes were made without it, and changing that would lock people out.
    scryptCallback(password, salt, length, (error, key) => (error ? reject(error) : resolve(key)));
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${(await scrypt(password, salt, KEY_LENGTH)).toString("hex")}`;
}

/** A well-formed hash that matches nothing, so a missing account costs as much time as a wrong password. */
export const DUMMY_HASH = `${"00".repeat(16)}:${"00".repeat(KEY_LENGTH)}`;

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [saltHex, hashHex] = stored.split(":");
  if (!saltHex || !hashHex || !/^[0-9a-f]+$/i.test(saltHex) || !/^[0-9a-f]+$/i.test(hashHex)) return false;
  const expected = Buffer.from(hashHex, "hex");
  if (expected.length === 0) return false;
  const actual = await scrypt(password, Buffer.from(saltHex, "hex"), expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
