import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { copyFile, mkdir, readdir, rename, rm, stat, statfs } from "node:fs/promises";
import path from "node:path";
import { copiesToRemove, firstToGo, newestFirst, readCopyName, roomNeeded, type CopyFile } from "@/lib/domain/school-server/copies";
import { fileDataDir } from "@/lib/server/db/config";

/** Safety copies on the disk: listing them, making room, and putting one on another drive. */
export const copiesDir = (): string => path.resolve(process.env.MINDSPARK_COPIES_DIR?.trim() || path.join(fileDataDir(), "copies"));

/** Only files with a name we give. Anything else in the folder is somebody's, and is left alone. */
export async function copiesIn(dir: string): Promise<CopyFile[]> {
  const names = await readdir(dir).catch(() => [] as string[]);
  const files: CopyFile[] = [];
  for (const name of names) {
    const read = readCopyName(name);
    const info = read && (await stat(path.join(dir, name)).catch(() => null));
    if (read && info?.isFile()) files.push({ name, ...read, bytes: info.size });
  }
  return newestFirst(files);
}

/** Bytes free on the drive a folder is on. Null when the drive isn't there. */
export async function freeOn(dir: string): Promise<number | null> {
  try {
    const { bavail, bsize } = await statfs(dir);
    return bavail * bsize;
  } catch {
    return null;
  }
}

export async function folderSize(dir: string): Promise<number> {
  let total = 0;
  for (const entry of await readdir(dir, { withFileTypes: true, recursive: true }).catch(() => [])) {
    if (entry.isFile()) total += (await stat(path.join(entry.parentPath, entry.name)).catch(() => null))?.size ?? 0;
  }
  return total;
}

const remove = (dir: string, file: CopyFile) => rm(path.join(dir, file.name), { force: true });

/** Takes away the copies that have had their time. */
export async function tidyCopies(dir: string, now: number): Promise<void> {
  for (const file of copiesToRemove(await copiesIn(dir), now)) await remove(dir, file);
}

/** Lets the oldest copies go early if that is what it takes. False when there still isn't room: the newest is never given up. */
export async function makeRoom(dir: string, bytes: number): Promise<boolean> {
  for (;;) {
    const free = await freeOn(dir);
    if (free === null || free >= roomNeeded(bytes)) return free !== null;
    const oldest = firstToGo(await copiesIn(dir));
    if (!oldest) return false;
    await remove(dir, oldest);
  }
}

async function digest(file: string): Promise<string> {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk as Buffer);
  return hash.digest("hex");
}

/** What the folder on another drive is called. */
export const FOLDER = "Mindspark safety copies";

/* A memory stick has nothing else to leave room for, so only the copy itself has to fit. */
const SPARE_ON_DRIVE = 20 * 1024 * 1024;

/** Puts a copy on another drive and reads it back, because memory sticks fail quietly. */
export async function putOnDrive(source: string, drive: string, now: number): Promise<{ ok: true } | { ok: false; message: string }> {
  const letter = drive.slice(0, 2);
  const free = await freeOn(drive);
  if (free === null) return { ok: false, message: `Drive ${letter} isn't plugged in.` };
  const dir = path.join(drive, FOLDER);
  const target = path.join(dir, path.basename(source));
  try {
    await mkdir(dir, { recursive: true });
    await tidyCopies(dir, now);
    const { size } = await stat(source);
    while ((await freeOn(drive) ?? 0) < size + SPARE_ON_DRIVE) {
      const oldest = firstToGo(await copiesIn(dir));
      if (!oldest) return { ok: false, message: `Drive ${letter} is full. Make some room on it, or use another one.` };
      await remove(dir, oldest);
    }
    await copyFile(source, `${target}.part`);
    if ((await digest(source)) !== (await digest(`${target}.part`))) {
      await rm(`${target}.part`, { force: true });
      return { ok: false, message: `The copy on drive ${letter} did not come out right. The drive may be failing: use another one.` };
    }
    await rename(`${target}.part`, target);
    return { ok: true };
  } catch {
    await rm(`${target}.part`, { force: true }).catch(() => undefined);
    return { ok: false, message: `Mindspark couldn't write to drive ${letter}. It may be locked or full.` };
  }
}
