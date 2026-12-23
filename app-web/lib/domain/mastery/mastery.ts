import { localDate } from "@/lib/domain/student/activity";
import { addDays } from "@/lib/domain/utme/evidence";

export type MasteryState = "not_started" | "exploring" | "developing" | "proficient" | "mastered";

export interface MasteryRecord {
  subtopicId: string;
  score: number;
  state: MasteryState;
  evidenceCount: number;
  lastPractisedAt: string | null;
  /**
   * yyyy-mm-dd: bring this subtopic back by then, sooner than its score alone would. Set when a guess turned out
   * right or a "very sure" answer turned out wrong; cleared by the next confident right answer.
   */
  returnBy?: string;
}

export type MasteryMap = Record<string, MasteryRecord>;

export interface AttemptEvidence {
  subtopicId: string;
  correct: boolean;
  difficulty: 1 | 2 | 3;
  attempts: number;
  hintsUsed: number;
  /** How sure the student said they were (1 guessing, 2 fairly sure, 3 very sure). Absent when not asked. */
  confidence?: 1 | 2 | 3;
}

/** Days until a subtopic returns after a right guess, and after a confident miss. */
export const RETURN_AFTER_GUESS_DAYS = 3;
export const RETURN_AFTER_CONFIDENT_MISS_DAYS = 1;

/** The student's calendar day (Lagos), plus `days`: the same day the planner and notebook count in. */
function dayPlus(now: Date, days: number): string {
  return addDays(localDate(now), days);
}

/** The earlier of an existing return date and a new one: a closer return is never pushed back. */
function earlier(existing: string | undefined, next: string): string {
  return existing && existing < next ? existing : next;
}

export interface MasteryUpdate {
  record: MasteryRecord;
  delta: number;
  xpAwarded: number;
  reason: string;
}

export const MASTERY_THRESHOLDS: Array<{ state: MasteryState; min: number }> = [
  { state: "mastered", min: 85 },
  { state: "proficient", min: 65 },
  { state: "developing", min: 40 },
  { state: "exploring", min: 1 },
  { state: "not_started", min: 0 },
];

export function scoreToState(score: number): MasteryState {
  return MASTERY_THRESHOLDS.find((t) => score >= t.min)?.state ?? "not_started";
}

export function emptyRecord(subtopicId: string): MasteryRecord {
  return { subtopicId, score: 0, state: "not_started", evidenceCount: 0, lastPractisedAt: null };
}

/**
 * Once a student has attempted a subtopic it is at least "exploring", even at 0%: a run of
 * wrong answers is still engagement, and "not started" next to six answered questions is false.
 */
function stateFor(score: number, evidenceCount: number): MasteryState {
  const state = scoreToState(score);
  return evidenceCount > 0 && state === "not_started" ? "exploring" : state;
}

export function getRecord(mastery: MasteryMap, subtopicId: string): MasteryRecord {
  const record = mastery[subtopicId];
  if (!record) return emptyRecord(subtopicId);
  // Records saved before stateFor existed can carry "not_started" alongside evidence.
  return { ...record, state: stateFor(record.score, record.evidenceCount) };
}

/**
 * Deterministic and explainable. Correct answers gain more on harder questions
 * and less when hints were used; incorrect answers cost a small amount so a
 * single slip never wipes out demonstrated learning.
 */
export function applyEvidence(current: MasteryRecord, evidence: AttemptEvidence, now = new Date()): MasteryUpdate {
  const timestamp = now.toISOString();

  if (!evidence.correct) {
    const score = Math.max(0, current.score - 3);
    const confidentMiss = evidence.confidence === 3;
    return {
      record: {
        ...current,
        score,
        state: stateFor(score, current.evidenceCount + 1),
        evidenceCount: current.evidenceCount + 1,
        lastPractisedAt: timestamp,
        // A confident miss is the strongest sign of a misunderstanding, so the subtopic comes back tomorrow.
        ...(confidentMiss ? { returnBy: earlier(current.returnBy, dayPlus(now, RETURN_AFTER_CONFIDENT_MISS_DAYS)) } : {}),
      },
      delta: score - current.score,
      xpAwarded: 0,
      reason: confidentMiss
        ? "Wrong, though you were very sure. Mastery reduced slightly, and this subtopic comes back tomorrow."
        : "Incorrect answer — mastery reduced slightly and this concept will return sooner.",
    };
  }

  const independencePenalty = Math.min(9, (evidence.attempts - 1) * 3 + evidence.hintsUsed * 3);
  const fullGain = Math.max(2, 7 + evidence.difficulty * 4 - independencePenalty);
  const guessed = evidence.confidence === 1;
  const gain = guessed ? Math.max(1, Math.round(fullGain / 2)) : fullGain;
  const score = Math.min(100, current.score + gain);
  // A guess that came off proves little, so the subtopic returns in a few days; a confident right answer settles it.
  const returnBy = guessed ? earlier(current.returnBy, dayPlus(now, RETURN_AFTER_GUESS_DAYS)) : evidence.confidence ? undefined : current.returnBy;
  const record: MasteryRecord = {
    ...current,
    score,
    state: scoreToState(score),
    evidenceCount: current.evidenceCount + 1,
    lastPractisedAt: timestamp,
  };
  if (returnBy) record.returnBy = returnBy;
  else delete record.returnBy;

  return {
    record,
    delta: score - current.score,
    xpAwarded: calculateXp(evidence),
    reason: guessed
      ? "Correct, but you were guessing, so it counts for less."
      : evidence.hintsUsed > 0
        ? "Correct with help — mastery gained with a reduced independence bonus."
        : "Correct and independent — strong evidence of understanding.",
  };
}

/** XP for one answer. A right answer the student said was a guess earns half, as it does for mastery. */
export function calculateXp(evidence: AttemptEvidence): number {
  if (!evidence.correct) return 0;
  const base = evidence.difficulty === 1 ? 10 : evidence.difficulty === 2 ? 20 : 35;
  const full = Math.max(5, base - evidence.hintsUsed * 5 - (evidence.attempts - 1) * 3);
  return evidence.confidence === 1 ? Math.max(1, Math.round(full / 2)) : full;
}

/** Topic and subject mastery are always derived, never stored, so they cannot drift. */
export function aggregateMastery(mastery: MasteryMap, subtopicIds: string[]): { score: number; state: MasteryState } {
  if (subtopicIds.length === 0) return { score: 0, state: "not_started" };
  const total = subtopicIds.reduce((sum, id) => sum + getRecord(mastery, id).score, 0);
  const score = Math.round(total / subtopicIds.length);
  return { score, state: scoreToState(score) };
}

export const UNLOCK_THRESHOLD = 40;

/**
 * Prerequisites guide sequence; they never hard-block access. A student who
 * wants to jump ahead may, and a prerequisite whose content is not yet
 * authored must not strand them. `isUnlocked` reports readiness, and callers
 * present a suggestion rather than a barrier. A subtopic in `placedPast` (before
 * the student's starting point, lib/domain/placement) is not suggested first.
 */
export function isUnlocked(mastery: MasteryMap, prerequisites: string[], placedPast?: ReadonlySet<string>): boolean {
  return prerequisites.every((id) => placedPast?.has(id) || getRecord(mastery, id).score >= UNLOCK_THRESHOLD);
}

export function lockReason(
  mastery: MasteryMap,
  prerequisites: string[],
  nameOf: (id: string) => string,
  placedPast?: ReadonlySet<string>,
): string | null {
  const blocking = prerequisites.filter((id) => !placedPast?.has(id) && getRecord(mastery, id).score < UNLOCK_THRESHOLD);
  if (blocking.length === 0) return null;
  return `We suggest ${blocking.map(nameOf).join(" and ")} first — but you can start here if you prefer.`;
}

export function weakestSubtopics(mastery: MasteryMap, candidateIds: string[], limit = 5): string[] {
  return [...candidateIds]
    .filter((id) => getRecord(mastery, id).evidenceCount > 0)
    .sort((a, b) => getRecord(mastery, a).score - getRecord(mastery, b).score)
    .slice(0, limit);
}
