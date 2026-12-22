import "server-only";
import { createMockStore } from "@/lib/server/exams/mock-store";

/**
 * Work in progress in the maths workspace: the lines typed so far on one problem, so a reload or a lost connection
 * does not start the student again. Lines only (no marks, no mastery). It reuses the per-profile session store
 * (`.dev-data/workspace-drafts/`, or `mock_sessions` rows under that name in database mode), which keeps the 20
 * most recently saved problems. Not in the export file: a draft is scratch work, and the answers that count are
 * already in the evidence log.
 */
export interface WorkspaceDraft {
  /** The problem reference, `q:<question id>` or `ex:<worked example id>`. */
  id: string;
  lines: string[];
  savedAt: string;
  /** Storage needs one; a draft never expires on its own. */
  deadline: string;
}

const store = createMockStore<WorkspaceDraft>("workspace-drafts");
const NEVER = "2999-12-31T00:00:00.000Z";

export async function readDraft(profileId: string | null, ref: string): Promise<string[]> {
  if (!profileId) return [];
  return (await store.getMock(profileId, ref))?.lines ?? [];
}

/** Saves the lines (an empty list clears the draft). */
export async function saveDraft(profileId: string, ref: string, lines: string[], now = new Date()): Promise<void> {
  await store.saveMock(profileId, { id: ref, lines, savedAt: now.toISOString(), deadline: NEVER });
}

export async function clearDraftsFor(profileId: string): Promise<void> {
  await store.clearMocksFor(profileId);
}
