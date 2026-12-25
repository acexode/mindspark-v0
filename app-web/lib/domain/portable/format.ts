import { z } from "zod";

/**
 * The `.mindspark` file: everything we hold about one student, in one file they can keep, move to another device
 * or bring to the hosted app. On disk it is gzip'd JSON (Node's zlib, no archive format needed):
 *
 *   { manifest, payload }          payload is the JSON text of the export, so the checksum is over exact bytes
 *   { manifest, sealed }           the same text, encrypted with a password (AES-256-GCM, key from scrypt)
 *
 * The manifest is never encrypted, so a file can be recognised (and a newer one refused kindly) before any password
 * is asked for. It holds nothing about the student: no name, no counts.
 */
export const EXPORT_FORMAT = "mindspark-export";
/** Bump when the payload shape changes, and add a step to `migrate.ts` from the old version. */
export const CURRENT_EXPORT_VERSION = 10;
export const FILE_EXTENSION = ".mindspark";

/** Largest file accepted for import. A busy student's export is a few hundred kilobytes compressed. */
export const MAX_FILE_BYTES = 20 * 1024 * 1024;
/** Largest payload once unzipped: stops a small "zip bomb" file from filling memory. */
export const MAX_PAYLOAD_BYTES = 120 * 1024 * 1024;

export const MIN_PASSWORD = 6;
export const MAX_PASSWORD = 200;

const iso = z.string().min(10).max(40);

export const manifestSchema = z.object({
  format: z.literal(EXPORT_FORMAT),
  formatVersion: z.number().int().positive(),
  /** The app version that wrote the file, for support; migrations go by formatVersion only. */
  appVersion: z.string().max(40),
  createdAt: iso,
  encrypted: z.boolean(),
  /** "sha256-" and the hex digest of the payload text (before encryption). */
  checksum: z.string().regex(/^sha256-[0-9a-f]{64}$/),
});
export type ExportManifest = z.infer<typeof manifestSchema>;

/** Base64url parts of a password-sealed payload. The scrypt cost travels with the file so it can change later. */
export const sealedSchema = z.object({
  kdf: z.object({
    name: z.literal("scrypt"),
    N: z.number().int().min(1024).max(2 ** 16),
    r: z.number().int().min(1).max(8),
    p: z.number().int().min(1).max(4),
    salt: z.string().min(16).max(64),
  }),
  iv: z.string().min(16).max(24),
  tag: z.string().min(20).max(24),
  data: z.string(),
});
export type SealedPayload = z.infer<typeof sealedSchema>;

export const envelopeSchema = z.union([
  z.object({ manifest: manifestSchema, payload: z.string() }),
  z.object({ manifest: manifestSchema, sealed: sealedSchema }),
]);
export type ExportEnvelope = z.infer<typeof envelopeSchema>;

/** Only the format check, so a newer file is told apart from a broken one before its own shape is read. */
export const headerSchema = z.object({
  manifest: z.object({ format: z.literal(EXPORT_FORMAT), formatVersion: z.number().int().positive() }).passthrough(),
});

/** Why a file could not be read. Each has its own calm message in the UI. */
export type ImportProblem =
  | "too-big"
  | "not-mindspark"
  | "corrupt"
  | "newer"
  | "password-needed"
  | "wrong-password"
  | "invalid";

export const IMPORT_PROBLEM_MESSAGES: Record<ImportProblem, string> = {
  "too-big": "That file is too big to be a Mindspark progress file.",
  "not-mindspark": "That isn't a Mindspark progress file. Choose the file that ends in .mindspark.",
  corrupt: "This file is damaged, so it can't be read safely. Download it again from the other device.",
  newer: "This file comes from a newer version of Mindspark. Update this app first, then try again.",
  "password-needed": "This file is locked with a password. Type the password you chose when you downloaded it.",
  "wrong-password": "That password doesn't open this file. Check it and try again.",
  invalid: "Some of the progress in this file doesn't look right, so nothing was brought in.",
};

export function fileNameFor(preferredName: string, createdAt: string): string {
  const slug = preferredName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "progress";
  return `mindspark-${slug}-${createdAt.slice(0, 10)}${FILE_EXTENSION}`;
}
