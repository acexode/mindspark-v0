import { createCipheriv, createDecipheriv, randomBytes, scrypt as scryptCallback } from "node:crypto";

/**
 * Encryption with a password the student chooses (a downloaded progress file). AES-256-GCM, the key derived with
 * scrypt from the password and a random salt; the cost travels with the sealed value, so it can be raised later
 * and old files still open. `context` is bound as additional data (the file's manifest), so a sealed payload moved
 * under another manifest does not open.
 *
 * Unlike `sealed.ts` (server key, short secrets), the key here is the student's own: lose the password and the
 * file cannot be opened by anyone, including us.
 */
export interface PassphraseParams {
  N: number;
  r: number;
  p: number;
}

/** About 0.1 s on a laptop, 16 MiB: comfortable for one download, slow for anyone guessing passwords. */
export const PASSPHRASE_PARAMS: PassphraseParams = { N: 2 ** 14, r: 8, p: 1 };
/** Highest cost a file may ask for: 64 MiB, so a hostile file cannot make one import eat the server. */
export const MAX_PASSPHRASE_PARAMS: PassphraseParams = { N: 2 ** 16, r: 8, p: 4 };

export interface PassphraseSealed {
  kdf: { name: "scrypt"; N: number; r: number; p: number; salt: string };
  iv: string;
  tag: string;
  data: string;
}

/** The 256-bit key a password gives with this salt and cost. */
export function deriveKey(password: string, salt: Buffer, { N, r, p }: PassphraseParams): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password.normalize("NFC"), salt, 32, { N, r, p, maxmem: 128 * r * (N + 2) + 128 * r * p + 1024 * 1024 }, (error, key) =>
      error ? reject(error) : resolve(key),
    );
  });
}

export async function sealWithPassphrase(plaintext: Buffer, password: string, context: string, params = PASSPHRASE_PARAMS): Promise<PassphraseSealed> {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = await deriveKey(password, salt, params);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(context, "utf-8"));
  const data = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return {
    kdf: { name: "scrypt", ...params, salt: salt.toString("base64url") },
    iv: iv.toString("base64url"),
    tag: cipher.getAuthTag().toString("base64url"),
    data: data.toString("base64url"),
  };
}

/** The plaintext, or null for a wrong password, a different context or a tampered value. */
export async function openWithPassphrase(sealed: PassphraseSealed, password: string, context: string): Promise<Buffer | null> {
  const { N, r, p } = sealed.kdf;
  if (N > MAX_PASSPHRASE_PARAMS.N || r > MAX_PASSPHRASE_PARAMS.r || p > MAX_PASSPHRASE_PARAMS.p || (N & (N - 1)) !== 0) return null;
  const salt = Buffer.from(sealed.kdf.salt, "base64url");
  const iv = Buffer.from(sealed.iv, "base64url");
  const tag = Buffer.from(sealed.tag, "base64url");
  if (iv.length !== 12 || tag.length !== 16 || salt.length < 8) return null;
  try {
    const key = await deriveKey(password, salt, { N, r, p });
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAAD(Buffer.from(context, "utf-8"));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(Buffer.from(sealed.data, "base64url")), decipher.final()]);
  } catch {
    return null;
  }
}
