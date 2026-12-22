import type { HomeworkSession } from "@/lib/domain/homework/types";
import { createMockStore } from "@/lib/server/exams/mock-store";

/**
 * Homework sessions per profile. They reuse the per-profile session store the exam mocks use (`.dev-data/homework/`,
 * or `mock_sessions` rows under the name "homework" with `MINDSPARK_STORE=db`), which keeps the 20 most recently
 * started: older ones drop off. Every change goes through `changeHomework`, one read-and-write under the session's
 * lock (a row lock in the database), so two requests for the same session never lose each other's changes.
 *
 * Deleting a student clears this store with the others (`sessionsEraser`, lib/server/exams/session-erasure.ts).
 */
const store = createMockStore<HomeworkSession>("homework");

/** Far enough ahead that storage never treats a session as expired. */
export const NEVER = "2999-12-31T00:00:00.000Z";

export function listHomework(profileId: string): Promise<HomeworkSession[]> {
  return store.listMocks(profileId);
}

export function getHomework(profileId: string, id: string): Promise<HomeworkSession | null> {
  return store.getMock(profileId, id);
}

/** Adds a new session as the newest (the oldest beyond the 20 kept is dropped). */
export async function saveNewHomework(profileId: string, session: HomeworkSession): Promise<void> {
  await store.saveMock(profileId, session);
}

/**
 * Changes one session: `fn` gets the stored session and returns the new one (or null to write nothing). Slow work,
 * such as a model call, belongs before this, not inside it.
 */
export function changeHomework(
  profileId: string,
  id: string,
  fn: (session: HomeworkSession) => HomeworkSession | null,
): Promise<HomeworkSession | null> {
  return store.updateMockWith(profileId, id, (session) => {
    if (!session) return { result: null };
    const next = fn(session);
    return next ? { result: next, write: next } : { result: session };
  });
}

export function deleteHomework(profileId: string, id: string): Promise<boolean> {
  return store.removeMock(profileId, id);
}

export async function clearHomeworkFor(profileId: string): Promise<void> {
  await store.clearMocksFor(profileId);
}
