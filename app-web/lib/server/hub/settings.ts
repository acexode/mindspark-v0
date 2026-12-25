import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { fileDataDir } from "@/lib/server/db/config";

/**
 * What a school server remembers about itself. A small file beside the database, not a table: it is about this computer,
 * so it must not travel to another one inside a copy.
 */
const lockSchema = z.object({ N: z.number(), r: z.number(), p: z.number(), salt: z.string(), key: z.string() });
/** The key safety copies are locked with. Made from a password that is itself never kept (copies/lock.ts). */
export type CopyLock = z.infer<typeof lockSchema>;

const settingsSchema = z.object({
  /** The address somebody chose for the wall, when the computer has several. */
  address: z.string().nullable().catch(null),
  /** Another drive that gets each copy too, as "E:\\". */
  drive: z.string().nullable().catch(null),
  lock: lockSchema.nullable().catch(null),
  /** Why the last try at a copy failed, in words for the page. Cleared by the next good one. */
  copyProblem: z.string().nullable().catch(null),
  /** When the other drive last got one. */
  driveAt: z.number().nullable().catch(null),
});
export type ServerSettings = z.infer<typeof settingsSchema>;

const EMPTY: ServerSettings = { address: null, drive: null, lock: null, copyProblem: null, driveAt: null };
const fileOf = () => path.join(fileDataDir(), "server-settings.json");

export function readServerSettings(): ServerSettings {
  const file = fileOf();
  if (!existsSync(file)) return EMPTY;
  try {
    return settingsSchema.parse({ ...EMPTY, ...(JSON.parse(readFileSync(file, "utf-8")) as object) });
  } catch {
    return EMPTY;
  }
}

export function changeServerSettings(patch: Partial<ServerSettings>): void {
  const file = fileOf();
  mkdirSync(path.dirname(file), { recursive: true });
  // Written beside and moved over, so a power cut leaves the old file or the new one, never half of either.
  writeFileSync(`${file}.new`, `${JSON.stringify({ ...readServerSettings(), ...patch }, null, 2)}\n`, { mode: 0o600 });
  renameSync(`${file}.new`, file);
}
