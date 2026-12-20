import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { eq, sql } from "drizzle-orm";
import type { StudentProfile } from "@/lib/domain/student/types";
import type { Db } from "@/lib/server/db/client";
import { profiles } from "@/lib/server/db/schema";

/**
 * Raw profile persistence by id: no cookies, no defaults. The profile store (store.ts) adds the session and
 * the default fields on top, so the file and database versions only have to agree on these five operations.
 */
export interface ProfileRepo {
  get(id: string): Promise<StudentProfile | null>;
  put(id: string, profile: StudentProfile): Promise<void>;
  /** Read, change and write one profile as a unit (a row lock in the database). */
  update(id: string, updater: (current: StudentProfile | null) => StudentProfile): Promise<StudentProfile>;
  remove(id: string): Promise<void>;
  list(): Promise<Array<{ id: string; profile: StudentProfile }>>;
}

type ProfileFile = Record<string, StudentProfile>;

export function createFileProfileRepo(dataDir: () => string): ProfileRepo {
  const file = () => path.join(dataDir(), "profiles.json");
  const readAll = (): ProfileFile => {
    if (!existsSync(file())) return {};
    try {
      return JSON.parse(readFileSync(file(), "utf-8")) as ProfileFile;
    } catch {
      return {};
    }
  };
  const writeAll = (store: ProfileFile) => {
    mkdirSync(dataDir(), { recursive: true });
    writeFileSync(file(), `${JSON.stringify(store, null, 2)}\n`);
  };

  return {
    get: async (id) => readAll()[id] ?? null,
    put: async (id, profile) => {
      const store = readAll();
      store[id] = profile;
      writeAll(store);
    },
    update: async (id, updater) => {
      const store = readAll();
      const next = updater(store[id] ?? null);
      store[id] = next;
      writeAll(store);
      return next;
    },
    remove: async (id) => {
      const store = readAll();
      if (!(id in store)) return;
      delete store[id];
      writeAll(store);
    },
    list: async () => Object.entries(readAll()).map(([id, profile]) => ({ id, profile })),
  };
}

export function createDbProfileRepo(getDb: () => Promise<Db>): ProfileRepo {
  const upsert = (db: Db, id: string, profile: StudentProfile) =>
    db
      .insert(profiles)
      .values({ id, data: profile })
      .onConflictDoUpdate({ target: profiles.id, set: { data: profile, updatedAt: sql`now()` } });

  return {
    get: async (id) => {
      const db = await getDb();
      const [row] = await db.select({ data: profiles.data }).from(profiles).where(eq(profiles.id, id));
      return row ? (row.data as StudentProfile) : null;
    },
    put: async (id, profile) => {
      await upsert(await getDb(), id, profile);
    },
    update: async (id, updater) => {
      const db = await getDb();
      return db.transaction(async (tx) => {
        const [row] = await tx.select({ data: profiles.data }).from(profiles).where(eq(profiles.id, id)).for("update");
        const next = updater(row ? (row.data as StudentProfile) : null);
        await upsert(tx, id, next);
        return next;
      });
    },
    remove: async (id) => {
      const db = await getDb();
      await db.delete(profiles).where(eq(profiles.id, id));
    },
    list: async () => {
      const db = await getDb();
      const rows = await db.select({ id: profiles.id, data: profiles.data }).from(profiles);
      return rows.map((row) => ({ id: row.id, profile: row.data as StudentProfile }));
    },
  };
}
