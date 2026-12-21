import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * AES-256-GCM for short secrets at rest. A sealed value is `enc:v1:<iv>:<tag>:<ciphertext>` (base64url), so it can sit
 * in the same text column or JSON file as the plain values it replaces and be told apart from them. `context` is bound
 * as additional data (we pass the profile id): a value copied to another row does not open.
 */
const PREFIX = "enc:v1:";
const IV_BYTES = 12;

export function isSealed(value: string): boolean {
  return value.startsWith(PREFIX);
}

export function seal(plaintext: string, context: string, key: Buffer): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(context, "utf-8"));
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf-8"), cipher.final()]);
  return `${PREFIX}${[iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString("base64url")).join(":")}`;
}

/** The plaintext, or null if the value is malformed, was sealed with another key, or belongs to another context. */
export function unseal(value: string, context: string, key: Buffer): string | null {
  if (!isSealed(value)) return null;
  const parts = value.slice(PREFIX.length).split(":");
  if (parts.length !== 3) return null;
  const [iv, tag, ciphertext] = parts.map((part) => Buffer.from(part, "base64url"));
  if (!iv || !tag || !ciphertext || iv.length !== IV_BYTES || tag.length !== 16) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAAD(Buffer.from(context, "utf-8"));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf-8");
  } catch {
    return null;
  }
}
