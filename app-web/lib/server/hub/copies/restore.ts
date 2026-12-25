import { existsSync } from "node:fs";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { count } from "drizzle-orm";
import { dbTarget, fileDataDir } from "@/lib/server/db/config";
import { openPglite } from "@/lib/server/db/client";
import { authUsers, schools } from "@/lib/server/db/schema";
import { CopyError, readCopy } from "./format";
import { DATABASE, SECRETS } from "./make";

export interface Restored {
  madeAt: string;
  school: string | null;
  accounts: number;
  /** Where what was here before is now. Null when there was nothing. */
  aside: string | null;
}

const stamp = (at: Date) => at.toISOString().slice(0, 19).replace(/[:T]/g, "-");

/**
 * Puts a school back to the moment of a safety copy. Only while the server is stopped: PGlite allows one program at a time.
 *
 * The copy is opened, checked, unpacked into a new folder and read as a database before anything that is here now is
 * touched; then what is here is moved aside, not deleted. If the last step fails, it is moved back.
 */
export async function restoreCopy(file: string, options: { password?: string; now?: Date } = {}): Promise<Restored> {
  const target = dbTarget();
  if (target.driver !== "pglite") throw new Error("Only a school's own server is restored from a safety copy.");
  const { header, files } = await readCopy(file, options.password);
  const database = files.find((f) => f.name === DATABASE);
  if (!database) throw new CopyError("damaged", "There is no database in this copy. Use another one.");

  const dataDir = path.resolve(fileDataDir());
  const fresh = `${target.dir}.restoring`;
  await mkdir(dataDir, { recursive: true });
  await rm(fresh, { recursive: true, force: true });
  let accounts = 0;
  try {
    // Opening it also brings an older copy's tables up to date.
    const handle = await openPglite(fresh, { from: database.bytes });
    try {
      accounts = (await handle.db.select({ n: count() }).from(authUsers))[0]?.n ?? 0;
      await handle.db.select({ n: count() }).from(schools);
    } finally {
      await handle.close();
    }
  } catch (error) {
    await rm(fresh, { recursive: true, force: true });
    throw new CopyError("damaged", `The database in this copy can't be opened, so nothing was changed. (${error instanceof Error ? error.message : String(error)})`);
  }

  const aside = path.join(dataDir, `before-restore-${stamp(options.now ?? new Date())}`);
  const moved: Array<[from: string, to: string]> = [];
  try {
    for (const from of [target.dir, ...SECRETS.map((s) => path.join(dataDir, s))]) {
      if (!existsSync(from)) continue;
      await mkdir(aside, { recursive: true });
      const to = path.join(aside, path.basename(from));
      await rename(from, to);
      moved.push([from, to]);
    }
    for (const secret of files.filter((f) => (SECRETS as readonly string[]).includes(f.name))) await writeFile(path.join(dataDir, secret.name), secret.bytes, { mode: 0o600 });
    await rename(fresh, target.dir);
  } catch (error) {
    for (const [from, to] of moved.reverse()) {
      await rm(from, { recursive: true, force: true });
      await rename(to, from);
    }
    await rm(fresh, { recursive: true, force: true });
    throw error;
  }
  return { madeAt: header.madeAt, school: header.school, accounts, aside: moved.length > 0 ? aside : null };
}
