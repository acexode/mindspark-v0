import type { EvidenceSource, LineStats, ReviewItem } from "./types";

export const MAX_RECENT = 40;

/** Adds one answer to a syllabus line's record. Returns a new object; the input is untouched. */
export function recordEvidence(
  stats: LineStats,
  lineId: string,
  correct: boolean,
  date: string,
  source: EvidenceSource,
): LineStats {
  const current = stats[lineId] ?? { attempts: 0, correct: 0, recent: [] };
  return {
    ...stats,
    [lineId]: {
      attempts: current.attempts + 1,
      correct: current.correct + (correct ? 1 : 0),
      recent: [[correct ? 1 : 0, date, source] as const, ...current.recent].slice(0, MAX_RECENT) as LineStats[string]["recent"],
    },
  };
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

const NEXT_STEP: Record<1 | 3 | 7, 3 | 7 | null> = { 1: 3, 3: 7, 7: null };

/**
 * Spaced review of mistakes: a wrong answer returns after 1 day, then 3, then 7.
 * Getting it right moves it to the next gap; right at the 7-day step clears it.
 * Getting it wrong again starts it over at 1 day.
 */
export function scheduleReview(queue: ReviewItem[], questionId: string, correct: boolean, today: string): ReviewItem[] {
  const existing = queue.find((item) => item.questionId === questionId);
  const rest = queue.filter((item) => item.questionId !== questionId);

  if (!correct) return [...rest, { questionId, dueOn: addDays(today, 1), step: 1 }];
  if (!existing) return queue;

  const next = NEXT_STEP[existing.step];
  return next === null ? rest : [...rest, { questionId, dueOn: addDays(today, next), step: next }];
}

export function dueReviews(queue: ReviewItem[], today: string): ReviewItem[] {
  return queue.filter((item) => item.dueOn <= today).sort((a, b) => a.dueOn.localeCompare(b.dueOn));
}

/**
 * The exam is usually in April, sometimes March. SS3 students sit it this school year,
 * SS2 students the year after. Past April, "this year's" exam has gone, so look a year ahead.
 */
export function defaultExamDate(classLevel: string, today: string, monthDay = "04-15"): string {
  const year = Number(today.slice(0, 4));
  const thisYears = `${year}-${monthDay}`;
  const ss3Exam = today <= addDays(thisYears, 15) ? thisYears : `${year + 1}-${monthDay}`;
  if (classLevel === "SS2") return `${Number(ss3Exam.slice(0, 4)) + 1}-${monthDay}`;
  return ss3Exam;
}
