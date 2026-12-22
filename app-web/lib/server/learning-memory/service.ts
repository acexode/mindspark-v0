import "server-only";
import { getQuestions } from "@/lib/content/loader";
import { toPublicQuestion, type PublicQuestion } from "@/lib/content/schema";
import { deriveMemory } from "@/lib/domain/learning-memory/derive";
import { readMisconceptionMap } from "@/lib/domain/misconceptions/summary";
import type { LearningMemory } from "@/lib/domain/learning-memory/types";
import { addDays } from "@/lib/domain/planner/dates";
import { localDate } from "@/lib/domain/student/activity";
import type { StudentProfile } from "@/lib/domain/student/types";
import { readEvidence } from "@/lib/server/evidence/store";
import { contentCatalogue } from "./catalogue";

/** Memory reads at most this far back: enough for a long holiday, and it bounds the read. */
const LOOKBACK_DAYS = 180;

/**
 * What Mindspark remembers about this student, derived now from their evidence log and profile. A failed read of
 * the log is not fatal: memory is a help, never a gate, so it degrades to what the profile alone says.
 */
export async function readLearningMemory(profile: StudentProfile, profileId: string | null, today = localDate()): Promise<LearningMemory> {
  const lookback = `${addDays(today, -LOOKBACK_DAYS)}T00:00:00.000Z`;
  const since = profile.memory?.since && profile.memory.since > lookback ? profile.memory.since : lookback;
  let events: Awaited<ReturnType<typeof readEvidence>> = [];
  if (profileId) {
    try {
      events = await readEvidence(profileId, { since, kinds: ["answer", "lesson", "tutor", "teachback", "misconception"] });
    } catch (error) {
      console.warn(`[memory] could not read the evidence log: ${(error as Error)?.name ?? "error"}`);
    }
  }
  return deriveMemory({ ...profile, misconceptions: readMisconceptionMap(profile.misconceptions) }, events, today, contentCatalogue);
}

/** Small, stable number from a string, so the same day shows the same question on every visit. */
function pickIndex(seed: string, length: number): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return h % length;
}

/**
 * One quick question for the welcome-back card: a reviewed (published) bank question from the subtopic, that
 * marks itself (options, no shared passage), unanswered first. Only the public shape leaves the server; the
 * answer goes through the ordinary practice action, which grades it.
 */
export function welcomeQuestion(profile: StudentProfile, subtopicId: string, today = localDate()): PublicQuestion | null {
  const quick = getQuestions(subtopicId).filter(
    (q) => q.provenance.reviewStatus === "published" && (q.type === "mcq" || q.type === "true_false") && !q.passageId,
  );
  if (quick.length === 0) return null;
  const seen = new Set(profile.answeredQuestionIds[subtopicId] ?? []);
  const fresh = quick.filter((q) => !seen.has(q.id));
  const pool = fresh.length > 0 ? fresh : quick;
  return toPublicQuestion(pool[pickIndex(`${subtopicId}:${today}`, pool.length)]!);
}
