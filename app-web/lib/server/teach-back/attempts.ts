import type { TeachBackAttempt } from "@/lib/domain/teach-back/types";
import { createMockStore } from "@/lib/server/exams/mock-store";

/**
 * The last teach-back per subtopic, so a student can reread what they wrote. Full answers are kept here, never on
 * the profile. It reuses the per-profile session store the exam mocks use (`.dev-data/teach-back/`, or the
 * `mock_sessions` table under the name "teach-back" with `MINDSPARK_STORE=db`), which keeps the 20 most recently
 * saved: older subtopics keep their best score and badge on the profile, only the text goes.
 */
const store = createMockStore<TeachBackAttempt>("teach-back");

/** Far enough ahead that storage never treats an attempt as expired. */
export const NEVER = "2999-12-31T00:00:00.000Z";

export async function lastAttempt(profileId: string | null, subtopicId: string): Promise<TeachBackAttempt | null> {
  if (!profileId) return null;
  return store.getMock(profileId, subtopicId);
}

export async function saveAttempt(profileId: string, attempt: TeachBackAttempt): Promise<void> {
  await store.saveMock(profileId, attempt);
}

/** Every kept attempt, newest saved first (for the student's own export). */
export async function listAttempts(profileId: string): Promise<TeachBackAttempt[]> {
  return store.listMocks(profileId);
}

export async function clearAttemptsFor(profileId: string): Promise<void> {
  await store.clearMocksFor(profileId);
}
