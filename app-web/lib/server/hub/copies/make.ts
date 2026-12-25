import { mkdir, readFile, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { copyName, type CopyReason } from "@/lib/domain/school-server/copies";
import { dbTarget, fileDataDir, storeMode } from "@/lib/server/db/config";
import { sharedHandle, type DbHandle } from "@/lib/server/db/client";
import { schools } from "@/lib/server/db/schema";
import { appVersion } from "@/lib/server/version";
import { changeServerSettings, readServerSettings } from "../settings";
import { copiesDir, copiesIn, folderSize, makeRoom, putOnDrive, tidyCopies } from "./files";
import { writeCopy, type Inside } from "./format";

/** Beside the database, these two are all that is needed: without `secret-key` no saved tutor key could be opened again. */
export const SECRETS = ["secret-key", "auth-secret"] as const;
export const DATABASE = "database.tar";

export type MadeCopy = { ok: true; file: string; bytes: number; drive: { ok: true } | { ok: false; message: string } | null } | { ok: false; message: string };

const NO_ROOM = "There isn't enough room on this computer for a safety copy. Delete files you don't need, then try again.";
const FAILED = "The safety copy could not be made. Try again; if it fails again, restart the computer.";

/** While one is being made, whoever asks for another gets that one. */
const key = Symbol.for("mindspark.hub.copying");
const holder = globalThis as typeof globalThis & { [key]?: Promise<MadeCopy> };
export const copyingNow = (): boolean => holder[key] !== undefined;

export function makeCopy(reason: CopyReason, options: { handle?: DbHandle; now?: Date } = {}): Promise<MadeCopy> {
  holder[key] ??= make(reason, options.now ?? new Date(), options.handle).finally(() => delete holder[key]);
  return holder[key];
}

async function make(reason: CopyReason, now: Date, own?: DbHandle): Promise<MadeCopy> {
  const target = dbTarget();
  if (storeMode() !== "db" || target.driver !== "pglite") return { ok: false, message: "Safety copies are made on a school's own server only." };
  const dir = copiesDir();
  const said = (message: string): MadeCopy => {
    changeServerSettings({ copyProblem: message });
    return { ok: false, message };
  };
  try {
    await mkdir(dir, { recursive: true });
    // Compressed it is a good deal smaller, so this is on the safe side.
    if (!(await makeRoom(dir, await folderSize(target.dir)))) return said(NO_ROOM);
    const handle = own ?? (await sharedHandle());
    const files: Inside[] = [];
    for (const name of SECRETS) {
      const from = path.join(fileDataDir(), name);
      if (existsSync(from)) files.push({ name, bytes: await readFile(from) });
    }
    // PGlite holds every query back while it writes its folder out, so what comes is one moment of the school's day.
    files.push({ name: DATABASE, bytes: await handle.dump!() });
    const [school] = await handle.db.select({ name: schools.name }).from(schools).limit(1);
    const settings = readServerSettings();
    const file = path.join(dir, copyName(now, reason));
    await writeCopy(file, { madeAt: now.toISOString(), app: appVersion().version, school: school?.name ?? null }, files, settings.lock);
    await tidyCopies(dir, now.getTime());
    const drive = settings.drive ? await putOnDrive(file, settings.drive, now.getTime()) : null;
    changeServerSettings({ copyProblem: null, ...(drive?.ok ? { driveAt: now.getTime() } : {}) });
    return { ok: true, file, bytes: (await stat(file)).size, drive };
  } catch (error) {
    console.error("[server] a safety copy failed:", error instanceof Error ? error.message : String(error));
    return said((error as NodeJS.ErrnoException).code === "ENOSPC" ? NO_ROOM : FAILED);
  }
}

/** The newest copy there is, whatever it was made for. */
export async function lastCopy() {
  return (await copiesIn(copiesDir()))[0] ?? null;
}
