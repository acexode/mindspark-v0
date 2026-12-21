import { createHash } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";
import {
  CURRENT_EXPORT_VERSION,
  envelopeSchema,
  EXPORT_FORMAT,
  headerSchema,
  MAX_FILE_BYTES,
  MAX_PAYLOAD_BYTES,
  type ExportEnvelope,
  type ExportManifest,
  type ImportProblem,
} from "@/lib/domain/portable/format";
import { migratePayload } from "@/lib/domain/portable/migrate";
import type { ExportPayload } from "@/lib/domain/portable/payload";
import { openWithPassphrase, sealWithPassphrase, type PassphraseParams } from "@/lib/server/secrets/passphrase";

/**
 * Turns an export into the bytes of a `.mindspark` file and back. Reading is defensive from the first byte: size,
 * gzip, JSON, format, version, password, checksum, then the payload's own schema; any failure is one of a few named
 * problems, never an exception, and never a partial result.
 */
export interface EncodeOptions {
  appVersion: string;
  now: Date;
  password?: string;
  /** Tests pass a cheap cost; real files use the default. */
  passphraseParams?: PassphraseParams;
}

const checksumOf = (text: string) => `sha256-${createHash("sha256").update(text, "utf-8").digest("hex")}`;

/** Additional data for the cipher: the parts of the manifest that must not be swapped under a sealed payload. */
const contextOf = (m: ExportManifest) => `${m.format}:${m.formatVersion}:${m.createdAt}:${m.checksum}`;

export async function encodeExport(payload: ExportPayload, { appVersion, now, password, passphraseParams }: EncodeOptions): Promise<Buffer> {
  const text = JSON.stringify(payload);
  const manifest: ExportManifest = {
    format: EXPORT_FORMAT,
    formatVersion: CURRENT_EXPORT_VERSION,
    appVersion,
    createdAt: now.toISOString(),
    encrypted: Boolean(password),
    checksum: checksumOf(text),
  };
  const envelope: ExportEnvelope = password
    ? { manifest, sealed: await sealWithPassphrase(Buffer.from(text, "utf-8"), password, contextOf(manifest), passphraseParams) }
    : { manifest, payload: text };
  return gzipSync(Buffer.from(JSON.stringify(envelope), "utf-8"));
}

export type DecodeResult = { ok: true; manifest: ExportManifest; payload: ExportPayload } | { ok: false; problem: ImportProblem };

const fail = (problem: ImportProblem): DecodeResult => ({ ok: false, problem });

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function unzip(bytes: Uint8Array): Buffer | ImportProblem {
  try {
    return gunzipSync(bytes, { maxOutputLength: MAX_PAYLOAD_BYTES });
  } catch (error) {
    return (error as { code?: string })?.code === "ERR_BUFFER_TOO_LARGE" ? "too-big" : "corrupt";
  }
}

export async function decodeExport(bytes: Uint8Array, password?: string): Promise<DecodeResult> {
  if (bytes.byteLength > MAX_FILE_BYTES) return fail("too-big");
  if (bytes.byteLength < 18 || bytes[0] !== 0x1f || bytes[1] !== 0x8b) return fail("not-mindspark");
  const unzipped = unzip(bytes);
  if (typeof unzipped === "string") return fail(unzipped);

  const raw = parseJson(unzipped.toString("utf-8"));
  if (raw === undefined) return fail("corrupt");
  const header = headerSchema.safeParse(raw);
  if (!header.success) return fail("not-mindspark");
  if (header.data.manifest.formatVersion > CURRENT_EXPORT_VERSION) return fail("newer");
  const envelope = envelopeSchema.safeParse(raw);
  if (!envelope.success) return fail("corrupt");
  const { manifest } = envelope.data;

  let text: string;
  if ("sealed" in envelope.data) {
    if (!password) return fail("password-needed");
    const opened = await openWithPassphrase(envelope.data.sealed, password, contextOf(manifest));
    if (!opened) return fail("wrong-password");
    text = opened.toString("utf-8");
  } else {
    text = envelope.data.payload;
  }
  if (checksumOf(text) !== manifest.checksum) return fail("corrupt");

  const payload = parseJson(text);
  if (payload === undefined) return fail("corrupt");
  const migrated = migratePayload(manifest.formatVersion, payload);
  return migrated.ok ? { ok: true, manifest, payload: migrated.payload } : fail(migrated.problem);
}
