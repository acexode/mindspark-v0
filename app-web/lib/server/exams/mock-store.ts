import type { StoredCoachSummary } from "@/lib/domain/exam-analytics/summary";
import type { MockEvent } from "@/lib/domain/exam-analytics/types";
import { byMode } from "@/lib/server/db/by-mode";
import { getDb } from "@/lib/server/db/client";
import { fileDataDir } from "@/lib/server/db/config";
import { createDbMockRepo, createFileMockRepo, type MockChanger, type MockRepo, type StoredMock } from "./mock-repo";

export type { MockChange, MockChanger } from "./mock-repo";

/**
 * Timed exam sessions per profile behind a narrow interface (like the materials store), so storage can change
 * without touching a page: `.dev-data/<folder>/` by default, the `mock_sessions` table with `MINDSPARK_STORE=db`.
 * The server owns the clock: startedAt and deadline are written here, never taken from the browser. UTME and
 * SSCE each get their own folder (the `store` column in the database).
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
  /**
   * What happened when, for the exam coach. Written only by the server, with the server's clock, from autosaves
   * and "question shown" pings. Sessions from before the trail existed have none.
   */
  events?: MockEvent[];
  /** Mastery of each subtopic on the paper just before it was marked, so the coach judges "strong topics" fairly. */
  masteryBefore?: Record<string, number>;
  /** The optional AI-written coach paragraph, kept so it is written once per paper (and again only for a new prompt version). */
  coachSummary?: StoredCoachSummary;
}

export const GRACE_MS = 30_000;

export interface MockStore<S extends StoredMock> {
  getMock(profileId: string, id: string): Promise<S | null>;
  /** The unsubmitted session still inside its time, if any. One at a time. */
  activeMock(profileId: string, now?: number): Promise<S | null>;
  /** Newest saved first. */
  listMocks(profileId: string): Promise<S[]>;
  /** Adds a session as the newest (or replaces it and makes it the newest). For new sessions. */
  saveMock(profileId: string, session: S): Promise<void>;
  /** Changes a stored session in place, keeping its position among the KEEP_MOCKS kept. False if it is gone. */
  updateMock(profileId: string, session: S): Promise<boolean>;
  /**
   * The way to change a running or marked session: `fn` gets the stored session (null if gone) and returns
   * `{ result, write? }`; the read and the write are one unit across every server (a row lock in the database), so a
   * view ping, an autosave, the submission and the coach summary never lose each other's changes. Do slow work (a
   * model call) before it, not inside: the session stays locked while `fn` runs.
   */
  updateMockWith<T>(profileId: string, id: string, fn: MockChanger<S, T>): Promise<T>;
  /** Deletes one session (a student removing their own homework); false when it was not there. */
  removeMock(profileId: string, id: string): Promise<boolean>;
  clearMocksFor(profileId: string): Promise<void>;
}

/** The store's behaviour, over any repo. Exported for the contract tests. */
export function mockStoreOver<S extends StoredMock>(repo: () => MockRepo<S>): MockStore<S> {
  return {
    getMock: async (profileId, id) => (await repo().list(profileId)).find((s) => s.id === id) ?? null,
    activeMock: async (profileId, now = Date.now()) =>
      (await repo().list(profileId)).find((s) => !s.submittedAt && Date.parse(s.deadline) + GRACE_MS > now) ?? null,
    listMocks: (profileId) => repo().list(profileId),
    saveMock: (profileId, session) => repo().save(profileId, session),
    updateMock: (profileId, session) => repo().update(profileId, session),
    updateMockWith: (profileId, id, fn) => repo().change(profileId, id, fn),
    removeMock: (profileId, id) => repo().remove(profileId, id),
    clearMocksFor: (profileId) => repo().clear(profileId),
  };
}

export function createMockStore<S extends StoredMock>(folder: string): MockStore<S> {
  const repo = byMode<MockRepo<S>>({
    file: () => createFileMockRepo<S>(() => fileDataDir(), folder),
    db: () => createDbMockRepo<S>(getDb, folder),
  });
  return mockStoreOver(repo);
}
