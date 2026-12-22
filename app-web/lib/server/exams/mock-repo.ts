import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { and, desc, eq, notInArray } from "drizzle-orm";
import { inTransaction, type Db } from "@/lib/server/db/client";
import { mockSessions } from "@/lib/server/db/schema";
import { withSessionLock } from "./session-lock";

/** The fields every stored exam session has; the rest of the session is opaque to storage. */
export type StoredMock = { id: string; submittedAt?: string; deadline: string };

/**
 * What a change to one session decides: the value to hand back, and the session to write (none: write nothing).
 */
export interface MockChange<S, T> {
  result: T;
  write?: S;
}

export type MockChanger<S, T> = (session: S | null) => MockChange<S, T> | Promise<MockChange<S, T>>;

/** Only the most recent sessions per profile and store are kept. */
export const KEEP_MOCKS = 20;

export interface MockRepo<S extends StoredMock> {
  /** Newest saved first, at most KEEP_MOCKS. */
  list(profileId: string): Promise<S[]>;
  /** Inserts or replaces a session and makes it the newest. */
  save(profileId: string, session: S): Promise<void>;
  /**
   * Replaces a stored session without moving it: autosaves, view pings, marking and a written coach summary change
   * a session, they do not make it newer. Returns false (and stores nothing) when the session is not there.
   */
  update(profileId: string, session: S): Promise<boolean>;
  /**
   * Reads one session, lets `fn` decide, and writes what it returns, as one unit: no other change to that session
   * can land between the read and the write, from this server or another. File: an in-process lock (one server).
   * Database: a transaction holding the session's row lock (`SELECT … FOR UPDATE`). The session is not moved.
   */
  change<T>(profileId: string, id: string, fn: MockChanger<S, T>): Promise<T>;
  /** Deletes one session; false when it was not there. */
  remove(profileId: string, id: string): Promise<boolean>;
  clear(profileId: string): Promise<void>;
}

function assertProfileId(profileId: string): void {
  if (!/^[a-zA-Z0-9-]+$/.test(profileId)) throw new Error("Invalid profile id");
}

export function createFileMockRepo<S extends StoredMock>(dataDir: () => string, folder: string): MockRepo<S> {
  const dir = () => path.join(dataDir(), folder);
  const fileFor = (profileId: string) => {
    assertProfileId(profileId);
    return path.join(dir(), `${profileId}.json`);
  };
  const readAll = (profileId: string): S[] => {
    const file = fileFor(profileId);
    if (!existsSync(file)) return [];
    try {
      return JSON.parse(readFileSync(file, "utf-8")) as S[];
    } catch {
      return [];
    }
  };

  const update = async (profileId: string, session: S) => {
    const all = readAll(profileId);
    const at = all.findIndex((s) => s.id === session.id);
    if (at === -1) return false;
    all[at] = session;
    writeFileSync(fileFor(profileId), `${JSON.stringify(all)}\n`);
    return true;
  };

  return {
    list: async (profileId) => readAll(profileId),
    save: async (profileId, session) => {
      const next = [session, ...readAll(profileId).filter((s) => s.id !== session.id)].slice(0, KEEP_MOCKS);
      mkdirSync(dir(), { recursive: true });
      writeFileSync(fileFor(profileId), `${JSON.stringify(next)}\n`);
    },
    update,
    change: (profileId, id, fn) =>
      withSessionLock(`${folder}:${profileId}:${id}`, async () => {
        const { result, write } = await fn(readAll(profileId).find((s) => s.id === id) ?? null);
        if (write) await update(profileId, write);
        return result;
      }),
    remove: (profileId, id) =>
      withSessionLock(`${folder}:${profileId}:${id}`, async () => {
        const all = readAll(profileId);
        const next = all.filter((s) => s.id !== id);
        if (next.length === all.length) return false;
        writeFileSync(fileFor(profileId), `${JSON.stringify(next)}\n`);
        return true;
      }),
    clear: async (profileId) => {
      const file = fileFor(profileId);
      if (existsSync(file)) rmSync(file);
    },
  };
}

/**
 * `savedAt` orders sessions like the file store's "move to the front on save". It is taken from the clock but
 * kept strictly increasing per process, so two saves in the same millisecond still order correctly.
 */
let lastSaved = 0;
function nextSavedAt(): string {
  lastSaved = Math.max(Date.now(), lastSaved + 1);
  return new Date(lastSaved).toISOString();
}

export function createDbMockRepo<S extends StoredMock>(getDb: () => Promise<Db>, store: string): MockRepo<S> {
  const scope = (profileId: string) => and(eq(mockSessions.profileId, profileId), eq(mockSessions.store, store));

  const update = async (profileId: string, session: S) => {
    assertProfileId(profileId);
    const updated = await (await getDb())
      .update(mockSessions)
      .set({ data: session, deadline: session.deadline, submittedAt: session.submittedAt ?? null })
      .where(and(scope(profileId), eq(mockSessions.id, session.id)))
      .returning({ id: mockSessions.id });
    return updated.length > 0;
  };

  return {
    list: async (profileId) => {
      assertProfileId(profileId);
      const rows = await (await getDb())
        .select({ data: mockSessions.data })
        .from(mockSessions)
        .where(scope(profileId))
        .orderBy(desc(mockSessions.savedAt))
        .limit(KEEP_MOCKS);
      return rows.map((row) => row.data as S);
    },
    save: async (profileId, session) => {
      assertProfileId(profileId);
      const db = await getDb();
      const columns = { data: session, deadline: session.deadline, submittedAt: session.submittedAt ?? null, savedAt: nextSavedAt() };
      await db.transaction(async (tx) => {
        await tx
          .insert(mockSessions)
          .values({ profileId, store, id: session.id, ...columns })
          .onConflictDoUpdate({ target: [mockSessions.profileId, mockSessions.store, mockSessions.id], set: columns });
        const kept = tx
          .select({ id: mockSessions.id })
          .from(mockSessions)
          .where(scope(profileId))
          .orderBy(desc(mockSessions.savedAt))
          .limit(KEEP_MOCKS);
        await tx.delete(mockSessions).where(and(scope(profileId), notInArray(mockSessions.id, kept)));
      });
    },
    update,
    change: (profileId, id, fn) => {
      assertProfileId(profileId);
      // `getDb` inside the transaction is the transaction itself, so `update` (and anything `fn` reads) joins it.
      return inTransaction(async () => {
        const [row] = await (await getDb())
          .select({ data: mockSessions.data })
          .from(mockSessions)
          .where(and(scope(profileId), eq(mockSessions.id, id)))
          .for("update");
        const { result, write } = await fn(row ? (row.data as S) : null);
        if (write) await update(profileId, write);
        return result;
      });
    },
    remove: async (profileId, id) => {
      assertProfileId(profileId);
      const deleted = await (await getDb())
        .delete(mockSessions)
        .where(and(scope(profileId), eq(mockSessions.id, id)))
        .returning({ id: mockSessions.id });
      return deleted.length > 0;
    },
    clear: async (profileId) => {
      assertProfileId(profileId);
      await (await getDb()).delete(mockSessions).where(scope(profileId));
    },
  };
}
