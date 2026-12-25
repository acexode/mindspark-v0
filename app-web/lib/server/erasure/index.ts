import { accountEraser } from "@/lib/server/auth";
import { arenaRoomsEraser } from "@/lib/server/arena-live/store";
import { usageEraser } from "@/lib/server/ai/usage/store";
import { evidenceEraser } from "@/lib/server/evidence/store";
import { sessionsEraser } from "@/lib/server/exams/session-erasure";
import { materialsEraser } from "@/lib/server/materials/store";
import { profileEraser } from "@/lib/server/profile/store";
import { tutorKeyEraser } from "@/lib/server/profile/tutor-key-store";
import { vivaEraser } from "@/lib/server/viva/store";
import { boardsEraser } from "@/lib/server/board/store";
import { classMemberEraser, teacherEraser } from "@/lib/server/classes/erasers";
import { schoolLinksEraser } from "@/lib/server/schools/erasers";
import type { ProfileEraser } from "./types";

export type { ProfileEraser } from "./types";

/**
 * Deleting a student: the one place that knows every store holding anything under a profile id. Each store provides
 * its own eraser next to its code; this module only lists them. A new store adds its eraser here, and
 * `tests/guards/erasure-coverage.test.ts` fails until it does (every table, every session store, every module that
 * persists data must be claimed).
 *
 * No soft delete: rows and files are removed, not flagged. Backups are the operator's (docs/hosting-checklist.md).
 */

/** Everything a profile has except its sign-in. "Start again" uses these too. */
export const LEARNING_ERASERS: readonly ProfileEraser[] = [evidenceEraser, materialsEraser, sessionsEraser, vivaEraser, boardsEraser, arenaRoomsEraser, classMemberEraser, teacherEraser, tutorKeyEraser, profileEraser];

/** Erased only when the account goes: "Start again" keeps today's AI usage, so it cannot reset an allowance, and who a student's school and parents are. */
const ACCOUNT_ONLY_ERASERS: readonly ProfileEraser[] = [usageEraser, schoolLinksEraser];

/** Every eraser, the account last. */
export const ERASERS: readonly ProfileEraser[] = [...LEARNING_ERASERS, ...ACCOUNT_ONLY_ERASERS, accountEraser];

async function runAll(erasers: readonly ProfileEraser[], profileId: string): Promise<void> {
  const results = await Promise.allSettled(erasers.map((eraser) => eraser.erase(profileId)));
  const failed = erasers.filter((_, i) => results[i]?.status === "rejected").map((eraser) => eraser.name);
  if (failed.length > 0) throw new Error(`Deleting a profile failed in: ${failed.join(", ")}`);
}

/** Clears every store for the profile but keeps its account ("Start again"). */
export function eraseLearningData(profileId: string): Promise<void> {
  return runAll(LEARNING_ERASERS, profileId);
}

/**
 * Deletes everything for the profile in every store, then its account. If any store fails, the account is kept so
 * the student can sign in and try again; a second run finishes the job (every eraser is idempotent).
 *
 * The log line says only that a deletion happened and when: never who, never what.
 */
export async function deleteEverything(profileId: string, now = new Date()): Promise<{ deletedAt: string }> {
  const hadAccount = await accountEraser.holds(profileId);
  await runAll([...LEARNING_ERASERS, ...ACCOUNT_ONLY_ERASERS], profileId);
  await accountEraser.erase(profileId);
  const deletedAt = now.toISOString();
  console.info(`[privacy] ${hadAccount ? "an account" : "a guest profile"} and all its data were deleted at ${deletedAt}`);
  return { deletedAt };
}

/** The stores that still hold something for this profile (empty after a deletion). */
export async function storesHolding(profileId: string): Promise<string[]> {
  const held = await Promise.all(ERASERS.map(async (eraser) => ((await eraser.holds(profileId)) ? eraser.name : null)));
  return held.filter((name): name is string => name !== null);
}
