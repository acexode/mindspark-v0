import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { and, desc, eq, notInArray } from "drizzle-orm";
import type { Db } from "@/lib/server/db/client";
import { mockSessions } from "@/lib/server/db/schema";

/** The fields every stored exam session has; the rest of the session is opaque to storage. */
export type StoredMock = { id: string; submittedAt?: string; deadline: string };

/** Only the most recent sessions per profile and store are kept. */
export const KEEP_MOCKS = 20;

export interface MockRepo<S extends StoredMock> {
  /** Newest saved first, at most KEEP_MOCKS. */
  list(profileId: string): Promise<S[]>;
  /** Inserts or replaces a session and makes it the newest. */
  save(profileId: string, session: S): Promise<void>;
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

  return {
    list: async (profileId) => readAll(profileId),
    save: async (profileId, session) => {
      const next = [session, ...readAll(profileId).filter((s) => s.id !== session.id)].slice(0, KEEP_MOCKS);
      mkdirSync(dir(), { recursive: true });
      writeFileSync(fileFor(profileId), `${JSON.stringify(next)}\n`);
    },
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
    clear: async (profileId) => {
      assertProfileId(profileId);
      await (await getDb()).delete(mockSessions).where(scope(profileId));
    },
  };
}
