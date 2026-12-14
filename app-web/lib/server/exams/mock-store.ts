import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

/**
 * Timed exam sessions, file-backed per profile behind a narrow interface (like the materials store),
 * so a database can replace it without touching a page. The server owns the clock: startedAt and
 * deadline are written here, never taken from the browser. UTME and SSCE each get their own folder.
 */
export interface MockSection {
  subjectId: string;
  questionIds: string[];
}

export interface MockSessionOf<K extends string> {
  id: string;
  kind: K;
  sections: MockSection[];
  startedAt: string;
  /** ISO time after which answers are no longer accepted (plus a short grace period). */
  deadline: string;
  answers: Record<string, string>;
  flagged: string[];
  /** Parts that were short of questions, so the review can say so honestly. */
  shortfall: Array<{ subjectId: string; label: string; missing: number }>;
  submittedAt?: string;
  /** Filled on submission: question id -> correct. */
  marks?: Record<string, boolean>;
}

const KEEP = 20;
export const GRACE_MS = 30_000;

export interface MockStore<S extends { id: string; submittedAt?: string; deadline: string }> {
  getMock(profileId: string, id: string): S | null;
  /** The unsubmitted session still inside its time, if any. One at a time. */
  activeMock(profileId: string, now?: number): S | null;
  listMocks(profileId: string): S[];
  saveMock(profileId: string, session: S): void;
  clearMocksFor(profileId: string): void;
}

export function createMockStore<S extends { id: string; submittedAt?: string; deadline: string }>(folder: string): MockStore<S> {
  const dataDir = () => path.join(process.env.MINDSPARK_DATA_DIR ?? path.join(process.cwd(), ".dev-data"), folder);
  const fileFor = (profileId: string) => {
    if (!/^[a-zA-Z0-9-]+$/.test(profileId)) throw new Error("Invalid profile id");
    return path.join(dataDir(), `${profileId}.json`);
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
  const writeAll = (profileId: string, sessions: S[]) => {
    mkdirSync(dataDir(), { recursive: true });
    writeFileSync(fileFor(profileId), `${JSON.stringify(sessions.slice(0, KEEP))}\n`);
  };

  return {
    getMock: (profileId, id) => readAll(profileId).find((s) => s.id === id) ?? null,
    activeMock: (profileId, now = Date.now()) => readAll(profileId).find((s) => !s.submittedAt && Date.parse(s.deadline) + GRACE_MS > now) ?? null,
    listMocks: readAll,
    saveMock: (profileId, session) => writeAll(profileId, [session, ...readAll(profileId).filter((s) => s.id !== session.id)]),
    clearMocksFor: (profileId) => {
      const file = fileFor(profileId);
      if (existsSync(file)) rmSync(file);
    },
  };
}
