import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { eq, sql } from "drizzle-orm";
import type { Db } from "@/lib/server/db/client";
import { tutorKeys } from "@/lib/server/db/schema";

/** A student's own online-tutor key by profile id. Never part of the profile, which is sent to the browser. */
export interface TutorKeyRepo {
  get(profileId: string): Promise<string | null>;
  set(profileId: string, key: string): Promise<void>;
  remove(profileId: string): Promise<void>;
  list(): Promise<Array<{ profileId: string; key: string }>>;
}

type KeyFile = Record<string, string>;

export function createFileTutorKeyRepo(dataDir: () => string): TutorKeyRepo {
  const file = () => path.join(dataDir(), "tutor-keys.json");
  const readAll = (): KeyFile => {
    if (!existsSync(file())) return {};
    try {
      return JSON.parse(readFileSync(file(), "utf-8")) as KeyFile;
    } catch {
      return {};
    }
  };
  const writeAll = (store: KeyFile) => {
    mkdirSync(dataDir(), { recursive: true });
    writeFileSync(file(), `${JSON.stringify(store, null, 2)}\n`);
    try {
      chmodSync(file(), 0o600); // no effect on Windows; owner-only on macOS and Linux
    } catch {
      // Best effort.
    }
  };

  return {
    get: async (profileId) => readAll()[profileId] ?? null,
    set: async (profileId, key) => writeAll({ ...readAll(), [profileId]: key }),
    remove: async (profileId) => {
      const store = readAll();
      if (!(profileId in store)) return;
      delete store[profileId];
      writeAll(store);
    },
    list: async () => Object.entries(readAll()).map(([profileId, key]) => ({ profileId, key })),
  };
}

export function createDbTutorKeyRepo(getDb: () => Promise<Db>): TutorKeyRepo {
  return {
    get: async (profileId) => {
      const [row] = await (await getDb()).select({ key: tutorKeys.key }).from(tutorKeys).where(eq(tutorKeys.profileId, profileId));
      return row?.key ?? null;
    },
    set: async (profileId, key) => {
      await (await getDb())
        .insert(tutorKeys)
        .values({ profileId, key })
        .onConflictDoUpdate({ target: tutorKeys.profileId, set: { key, updatedAt: sql`now()` } });
    },
    remove: async (profileId) => {
      await (await getDb()).delete(tutorKeys).where(eq(tutorKeys.profileId, profileId));
    },
    list: async () => (await getDb()).select({ profileId: tutorKeys.profileId, key: tutorKeys.key }).from(tutorKeys),
  };
}
