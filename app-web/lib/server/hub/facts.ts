import "server-only";
import { readdir } from "node:fs/promises";
import { count, eq, inArray } from "drizzle-orm";
import { chosenAddress, type ServerAddress } from "@/lib/domain/school-server/address";
import type { CopyFile } from "@/lib/domain/school-server/copies";
import { internetUp, isDown, ollamaUrl, openaiDown } from "@/lib/server/ai/reach";
import { getDb } from "@/lib/server/db/client";
import { authUsers } from "@/lib/server/db/schema";
import { fileDataDir } from "@/lib/server/db/config";
import { appVersion, type AppVersion } from "@/lib/server/version";
import type { Helpers } from "@/lib/domain/school-server/words";
import { copiesDir, copiesIn, freeOn } from "./copies/files";
import { copyingNow } from "./copies/make";
import { peopleLately } from "./door";
import { thisComputer } from "./network";
import { readServerSettings } from "./settings";

export interface Drive {
  /** "E:\\" */
  path: string;
  free: number;
}

export interface ServerFacts {
  computer: string;
  address: ServerAddress | null;
  addresses: ServerAddress[];
  using: number;
  students: number;
  adults: number;
  copies: { last: CopyFile | null; count: number; bytes: number; problem: string | null; busy: boolean; locked: boolean; drive: string | null; driveThere: boolean; driveAt: number | null };
  free: number | null;
  helpers: Helpers;
  version: AppVersion;
}

async function howMany(roles: string[]): Promise<number> {
  const [row] = await (await getDb()).select({ n: count() }).from(authUsers).where(roles.length === 1 ? eq(authUsers.role, roles[0]!) : inArray(authUsers.role, roles));
  return row?.n ?? 0;
}

export async function serverFacts(): Promise<ServerFacts> {
  const { name, addresses } = thisComputer();
  const settings = readServerSettings();
  const [files, students, adults, free, driveFree] = await Promise.all([copiesIn(copiesDir()), howMany(["student"]), howMany(["adult", "teacher"]), freeOn(fileDataDir()), settings.drive ? freeOn(settings.drive) : null]);
  const env = process.env;
  return {
    computer: name,
    addresses,
    address: chosenAddress(addresses, settings.address),
    using: peopleLately(),
    students,
    adults,
    copies: { last: files[0] ?? null, count: files.length, bytes: files.reduce((sum, f) => sum + f.bytes, 0), problem: settings.copyProblem, busy: copyingNow(), locked: settings.lock !== null, drive: settings.drive, driveThere: driveFree !== null, driveAt: settings.driveAt },
    free,
    helpers: {
      internet: internetUp(),
      onlineKey: Boolean(env.OPENAI_API_KEY || (env.CLOUD_AI_API_KEY && env.CLOUD_AI_BASE_URL && env.CLOUD_AI_MODEL)),
      onlineUp: (Boolean(env.OPENAI_API_KEY) && !openaiDown()) || (Boolean(env.CLOUD_AI_API_KEY && env.CLOUD_AI_BASE_URL) && !isDown(env.CLOUD_AI_BASE_URL ?? "")),
      local: !isDown(ollamaUrl()),
    },
    version: appVersion(),
  };
}

/** Other drives a copy could go to. Not the one the school's work is on: a copy beside the original is lost with it. */
export async function otherDrives(): Promise<Drive[]> {
  if (process.platform !== "win32") return [];
  const own = copiesDir().slice(0, 1).toUpperCase();
  const letters = "DEFGHIJKLMNOPQRSTUVWXYZABC".split("").filter((l) => l !== own && l !== (process.env.SystemDrive ?? "C:").slice(0, 1).toUpperCase());
  const found = await Promise.all(
    letters.map(async (letter): Promise<Drive | null> => {
      const path = `${letter}:\\`;
      const free = await freeOn(path);
      // An empty card reader has a letter too, but nothing in it can be listed.
      return free !== null && free > 0 && (await readdir(path).then(() => true, () => false)) ? { path, free } : null;
    }),
  );
  return found.filter((d): d is Drive => d !== null);
}
