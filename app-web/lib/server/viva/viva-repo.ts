import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { and, count, eq, sql } from "drizzle-orm";
import type { VivaSession } from "@/lib/domain/viva/types";
import type { Db } from "@/lib/server/db/client";
import { vivaSessions } from "@/lib/server/db/schema";
import { withSessionLock } from "@/lib/server/exams/session-lock";

/** Raw per-profile viva persistence; the rules (the limit, the flow) are in store.ts and lib/domain/viva. */
export interface VivaRepo {
  /** In no particular order. */
  list(profileId: string): Promise<VivaSession[]>;
  count(profileId: string): Promise<number>;
  insert(profileId: string, session: VivaSession): Promise<void>;
  /**
   * Changes one session as a unit: no other change to it can land between the read and the write (an in-process
   * lock for files, a row lock in the database). Returns the new value, or null (writing nothing) when it is
   * missing or `change` returns null. Do slow work (a model call) before, not inside.
   */
  modify(profileId: string, id: string, change: (current: VivaSession) => VivaSession | null): Promise<VivaSession | null>;
  remove(profileId: string, id: string): Promise<boolean>;
  clear(profileId: string): Promise<void>;
}

function safeName(profileId: string): string {
  if (!/^[A-Za-z0-9_-]+$/.test(profileId)) throw new Error("Invalid profile id");
  return profileId;
}

export function createFileVivaRepo(dataDir: () => string): VivaRepo {
  const dir = () => path.join(dataDir(), "viva");
  const fileFor = (profileId: string) => path.join(dir(), `${safeName(profileId)}.json`);
  const readAll = (profileId: string): VivaSession[] => {
    const file = fileFor(profileId);
    if (!existsSync(file)) return [];
    try {
      return JSON.parse(readFileSync(file, "utf-8")) as VivaSession[];
    } catch {
      return [];
    }
  };
  const writeAll = (profileId: string, all: VivaSession[]) => {
    mkdirSync(dir(), { recursive: true });
    writeFileSync(fileFor(profileId), `${JSON.stringify(all)}\n`, { mode: 0o600 });
  };
  // One lock per student's file: every write rewrites the whole file.
  const locked = <T>(profileId: string, fn: () => T | Promise<T>) => withSessionLock(`viva:${safeName(profileId)}`, async () => fn());

  return {
    list: async (profileId) => readAll(profileId),
    count: async (profileId) => readAll(profileId).length,
    insert: (profileId, session) => locked(profileId, () => writeAll(profileId, [...readAll(profileId), session])),
    modify: (profileId, id, change) =>
      locked(profileId, () => {
        const all = readAll(profileId);
        const index = all.findIndex((s) => s.id === id);
        if (index === -1) return null;
        const next = change(all[index]);
        if (!next) return null;
        all[index] = next;
        writeAll(profileId, all);
        return next;
      }),
    remove: (profileId, id) =>
      locked(profileId, () => {
        const all = readAll(profileId);
        const next = all.filter((s) => s.id !== id);
        if (next.length === all.length) return false;
        writeAll(profileId, next);
        return true;
      }),
    clear: (profileId) => locked(profileId, () => rmSync(fileFor(profileId), { force: true })),
  };
}

export function createDbVivaRepo(getDb: () => Promise<Db>): VivaRepo {
  const one = (profileId: string, id: string) => and(eq(vivaSessions.profileId, profileId), eq(vivaSessions.id, id));

  return {
    list: async (profileId) => {
      const rows = await (await getDb()).select({ data: vivaSessions.data }).from(vivaSessions).where(eq(vivaSessions.profileId, profileId));
      return rows.map((row) => row.data as VivaSession);
    },
    count: async (profileId) => {
      const [row] = await (await getDb()).select({ n: count() }).from(vivaSessions).where(eq(vivaSessions.profileId, profileId));
      return row?.n ?? 0;
    },
    insert: async (profileId, session) => {
      await (await getDb()).insert(vivaSessions).values({ profileId, id: session.id, data: session, createdAt: session.createdAt });
    },
    modify: async (profileId, id, change) => {
      const db = await getDb();
      return db.transaction(async (tx) => {
        const [row] = await tx.select({ data: vivaSessions.data }).from(vivaSessions).where(one(profileId, id)).for("update");
        if (!row) return null;
        const next = change(row.data as VivaSession);
        if (!next) return null;
        await tx.update(vivaSessions).set({ data: next, updatedAt: sql`now()` }).where(one(profileId, id));
        return next;
      });
    },
    remove: async (profileId, id) => {
      const deleted = await (await getDb()).delete(vivaSessions).where(one(profileId, id)).returning({ id: vivaSessions.id });
      return deleted.length > 0;
    },
    clear: async (profileId) => {
      await (await getDb()).delete(vivaSessions).where(eq(vivaSessions.profileId, profileId));
    },
  };
}
