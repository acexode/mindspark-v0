import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";

/**
 * Password hashing for both store modes, with scrypt. Better Auth is configured to use these functions too, so an
 * account imported from `.dev-data/accounts.json` keeps its password.
 *
 * Two formats, both hex:
 * - current: `scrypt:N:r:p:salt:hash`. The parameters travel with the hash, so they can be raised again later.
 * - legacy: `salt:hash`, made with N=16384, r=8, p=1. Still verified; re-hashed on the next successful sign-in.
 *
 * New hashes use N=2^15, r=8, p=3: one of OWASP's equivalent scrypt settings (Password Storage Cheat Sheet). Memory
 * per hash is 128 * N * r = 32 MiB; p runs one after another, so it costs time, not memory. Node runs scrypt on
 * libuv's thread pool (4 threads unless UV_THREADPOOL_SIZE says otherwise), so one server process never holds more
 * than 4 hashes, 128 MiB, however many students sign in at once; the rest queue. About 0.2 s per hash on a laptop.
 *
 * Async on purpose: scrypt must not block other students' requests on a shared server.
 */
export interface ScryptParams {
  N: number;
  r: number;
  p: number;
}

export const SCRYPT_PARAMS: ScryptParams = { N: 2 ** 15, r: 8, p: 3 };
const LEGACY_PARAMS: ScryptParams = { N: 2 ** 14, r: 8, p: 1 };
const KEY_LENGTH = 64;
const PREFIX = "scrypt";
/** Highest cost a stored hash may ask for, so a corrupted or hostile row cannot make one check eat the server. */
const MAX_N = 2 ** 20;
const MAX_R = 16;
const MAX_P = 16;

/** Bytes scrypt needs: OpenSSL counts 128*r*(N+2) for V plus 128*r*p for B. Node refuses anything over maxmem. */
const memoryFor = ({ N, r, p }: ScryptParams) => 128 * r * (N + 2) + 128 * r * p;

/** Node reads files on the same few threads, so two are left free: a class logging in must not hold up everybody's pages. */
const AT_ONCE = Math.max(2, (Number(process.env.UV_THREADPOOL_SIZE) || 4) - 2);
const waiting: Array<() => void> = [];
let running = 0;

async function scrypt(password: string, salt: Buffer, length: number, params: ScryptParams): Promise<Buffer> {
  if (running >= AT_ONCE) await new Promise<void>((go) => waiting.push(go));
  else running += 1;
  try {
    return await derive(password, salt, length, params);
  } finally {
    // The place goes straight to whoever is next, so it is never counted twice.
    const next = waiting.shift();
    if (next) next();
    else running -= 1;
  }
}

function derive(password: string, salt: Buffer, length: number, params: ScryptParams): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    // No Unicode normalisation: existing hashes were made without it, and changing that would lock people out.
    scryptCallback(password, salt, length, { ...params, maxmem: memoryFor(params) + 1024 * 1024 }, (error, key) =>
      error ? reject(error) : resolve(key),
    );
  });
}

const HEX = /^[0-9a-f]+$/i;

interface ParsedHash {
  params: ScryptParams;
  salt: Buffer;
  hash: Buffer;
  legacy: boolean;
}

function parse(stored: string): ParsedHash | null {
  const parts = stored.split(":");
  let params: ScryptParams;
  let saltHex: string | undefined;
  let hashHex: string | undefined;
  let legacy = false;
  if (parts.length === 6 && parts[0] === PREFIX) {
    const [N, r, p] = parts.slice(1, 4).map((value) => (/^\d+$/.test(value) ? Number(value) : NaN));
    if (!N || !r || !p || N > MAX_N || r > MAX_R || p > MAX_P || (N & (N - 1)) !== 0 || N < 2) return null;
    params = { N, r, p };
    [saltHex, hashHex] = parts.slice(4);
  } else if (parts.length === 2) {
    params = LEGACY_PARAMS;
    [saltHex, hashHex] = parts;
    legacy = true;
  } else {
    return null;
  }
  if (!saltHex || !hashHex || !HEX.test(saltHex) || !HEX.test(hashHex)) return null;
  const hash = Buffer.from(hashHex, "hex");
  if (hash.length === 0) return null;
  return { params, salt: Buffer.from(saltHex, "hex"), hash, legacy };
}

export async function hashPassword(password: string, params: ScryptParams = SCRYPT_PARAMS): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, KEY_LENGTH, params);
  return [PREFIX, params.N, params.r, params.p, salt.toString("hex"), hash.toString("hex")].join(":");
}

/** A well-formed hash at today's cost that matches nothing, so a missing account costs as much as a wrong password. */
export const DUMMY_HASH = [PREFIX, SCRYPT_PARAMS.N, SCRYPT_PARAMS.r, SCRYPT_PARAMS.p, "00".repeat(16), "00".repeat(KEY_LENGTH)].join(":");

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parsed = parse(stored);
  if (!parsed) return false;
  const actual = await scrypt(password, parsed.salt, parsed.hash.length, parsed.params);
  return actual.length === parsed.hash.length && timingSafeEqual(actual, parsed.hash);
}

/** True when a stored hash is weaker than (or different from) what new hashes use: re-hash it after a good sign-in. */
export function needsRehash(stored: string): boolean {
  const parsed = parse(stored);
  if (!parsed) return false; // not ours to fix; it never verifies anyway
  const { N, r, p } = parsed.params;
  return parsed.legacy || N !== SCRYPT_PARAMS.N || r !== SCRYPT_PARAMS.r || p !== SCRYPT_PARAMS.p || parsed.hash.length !== KEY_LENGTH;
}
