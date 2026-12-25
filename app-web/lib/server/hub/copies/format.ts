import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { open, rename, rm } from "node:fs/promises";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGunzip, createGzip } from "node:zlib";
import { z } from "zod";
import type { CopyLock } from "../settings";
import { keyFor } from "./lock";

/**
 * One safety copy, one file:
 *
 *   a line of JSON (what it is, when, which version, how it is locked)
 *   the files inside, one after another, compressed, and locked if there is a password
 *   the last bytes: AES-GCM's tag when locked, otherwise a SHA-256 of everything before it
 *
 * So a copy that was cut short, or that a bad memory stick changed, is found out before anything is put back.
 * Each file inside is a line of JSON (name, size) followed by its bytes.
 */
const MAGIC = "mindspark-copy";
const headerSchema = z.object({
  magic: z.literal(MAGIC),
  format: z.literal(1),
  madeAt: z.string(),
  app: z.string(),
  school: z.string().nullable(),
  lock: z.object({ N: z.number(), r: z.number(), p: z.number(), salt: z.string(), iv: z.string() }).nullable(),
});
export type CopyHeader = z.infer<typeof headerSchema>;
export interface Inside {
  name: string;
  bytes: Uint8Array;
}

export class CopyError extends Error {
  constructor(readonly kind: "not-a-copy" | "damaged" | "password" | "newer", message: string) {
    super(message);
  }
}
const notACopy = () => new CopyError("not-a-copy", "This file is not a Mindspark safety copy.");
const damaged = () => new CopyError("damaged", "This copy is damaged: it is not the same as when it was made. Use another one.");

const tailSize = (header: CopyHeader) => (header.lock ? 16 : 32);

function* frames(files: readonly Inside[]): Generator<Uint8Array> {
  for (const { name, bytes } of files) {
    yield Buffer.from(`${JSON.stringify({ name, size: bytes.byteLength })}\n`);
    // In pieces: one enormous chunk would be compressed in one go and hold everybody up.
    for (let at = 0; at < bytes.byteLength; at += 1024 * 1024) yield bytes.subarray(at, at + 1024 * 1024);
  }
}

/** Written under another name and renamed when whole, so a power cut never leaves half a copy looking like one. */
export async function writeCopy(file: string, facts: Pick<CopyHeader, "madeAt" | "app" | "school">, files: readonly Inside[], lock: CopyLock | null): Promise<void> {
  const iv = randomBytes(12);
  const header: CopyHeader = { magic: MAGIC, format: 1, ...facts, lock: lock ? { N: lock.N, r: lock.r, p: lock.p, salt: lock.salt, iv: iv.toString("base64url") } : null };
  const head = Buffer.from(`${JSON.stringify(header)}\n`);
  const cipher = lock ? createCipheriv("aes-256-gcm", Buffer.from(lock.key, "base64url"), iv) : null;
  cipher?.setAAD(head);
  const hash = createHash("sha256").update(head);

  let first = true;
  const seal = new Transform({
    transform(chunk: Buffer, _encoding, done) {
      if (first) this.push(head);
      first = false;
      const out = cipher ? cipher.update(chunk) : chunk;
      if (!cipher) hash.update(out);
      done(null, out);
    },
    flush(done) {
      if (cipher) {
        this.push(cipher.final());
        this.push(cipher.getAuthTag());
      } else this.push(hash.digest());
      done();
    },
  });
  const part = `${file}.part`;
  try {
    await pipeline(Readable.from(frames(files)), createGzip({ level: 4 }), seal, createWriteStream(part, { mode: 0o600, flush: true }));
    await rename(part, file);
  } catch (error) {
    await rm(part, { force: true });
    throw error;
  }
}

export async function readCopyHeader(file: string): Promise<{ header: CopyHeader; head: Buffer; size: number }> {
  const handle = await open(file, "r");
  try {
    const { size } = await handle.stat();
    const start = Buffer.alloc(Math.min(size, 4096));
    await handle.read(start, 0, start.length, 0);
    const end = start.indexOf(0x0a);
    if (end < 0) throw notACopy();
    let said: unknown;
    try {
      said = JSON.parse(start.subarray(0, end).toString("utf-8"));
    } catch {
      throw notACopy();
    }
    if ((said as { magic?: unknown } | null)?.magic !== MAGIC) throw notACopy();
    if (((said as { format?: number }).format ?? 0) > 1) throw new CopyError("newer", "This copy was made by a newer Mindspark. Update this computer first.");
    const header = headerSchema.safeParse(said);
    if (!header.success) throw damaged();
    return { header: header.data, head: Buffer.from(start.subarray(0, end + 1)), size };
  } finally {
    await handle.close();
  }
}

async function readTail(file: string, size: number, length: number): Promise<Buffer> {
  const handle = await open(file, "r");
  try {
    const tail = Buffer.alloc(length);
    await handle.read(tail, 0, length, size - length);
    return tail;
  } finally {
    await handle.close();
  }
}

/** Takes the files out again. Nothing is handed over until the whole copy has been checked. */
export async function readCopy(file: string, password?: string): Promise<{ header: CopyHeader; files: Inside[] }> {
  const { header, head, size } = await readCopyHeader(file);
  const tail = tailSize(header);
  if (size <= head.length + tail) throw damaged();
  const end = await readTail(file, size, tail);
  const body = () => createReadStream(file, { start: head.length, end: size - tail - 1 });

  let opened: Transform;
  if (header.lock) {
    if (!password) throw new CopyError("password", "This copy has a password.");
    const key = await keyFor(password, header.lock);
    if (!key) throw damaged();
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(header.lock.iv, "base64url"));
    decipher.setAAD(head);
    decipher.setAuthTag(end);
    opened = decipher;
  } else {
    // A first pass over the file: what comes next can then be trusted.
    const hash = createHash("sha256").update(head);
    for await (const chunk of body()) hash.update(chunk as Buffer);
    if (!hash.digest().equals(end)) throw damaged();
    opened = new Transform({ transform: (chunk, _encoding, done) => done(null, chunk) });
  }

  const chunks: Buffer[] = [];
  try {
    await pipeline(body(), opened, createGunzip(), async (source: AsyncIterable<Buffer>) => {
      for await (const chunk of source) chunks.push(chunk);
    });
  } catch {
    if (header.lock) throw new CopyError("password", "That password doesn't open this copy, or the copy is damaged.");
    throw damaged();
  }
  return { header, files: unpack(Buffer.concat(chunks)) };
}

function unpack(all: Buffer): Inside[] {
  const files: Inside[] = [];
  let at = 0;
  while (at < all.length) {
    const end = all.indexOf(0x0a, at);
    if (end < 0) throw damaged();
    const { name, size } = z.object({ name: z.string(), size: z.number().int().nonnegative() }).parse(JSON.parse(all.subarray(at, end).toString("utf-8")));
    if (end + 1 + size > all.length) throw damaged();
    files.push({ name, bytes: all.subarray(end + 1, end + 1 + size) });
    at = end + 1 + size;
  }
  return files;
}
