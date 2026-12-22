/**
 * The coach's timed drill: a short set at a per-question pace taken from the coach's time plan. The pace only
 * shapes the clock on screen; answers are graded like any practice answer and nothing is taken off for time.
 */

export const DRILL_PACE_MIN = 15;
export const DRILL_PACE_MAX = 180;

/** A pace from a link: whole seconds within bounds, else the exam's own pace. */
export function drillPace(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  if (!raw || !Number.isFinite(n)) return Math.round(fallback);
  return Math.min(DRILL_PACE_MAX, Math.max(DRILL_PACE_MIN, Math.round(n)));
}

export interface DrillSummary {
  answered: number;
  right: number;
  withinPace: number;
  /** Right answers given within the pace: the habit the drill trains. */
  rightWithinPace: number;
  averageSeconds: number;
}

export function summariseDrill(results: ReadonlyArray<{ seconds: number; correct: boolean }>, pace: number): DrillSummary {
  const within = results.filter((r) => r.seconds <= pace);
  return {
    answered: results.length,
    right: results.filter((r) => r.correct).length,
    withinPace: within.length,
    rightWithinPace: within.filter((r) => r.correct).length,
    averageSeconds: results.length ? Math.round(results.reduce((s, r) => s + r.seconds, 0) / results.length) : 0,
  };
}

/** One sentence on how the drill went, for the end screen. */
export function drillVerdict(s: DrillSummary, pace: number): string {
  if (s.answered === 0) return "No answers yet.";
  const paceLine = s.withinPace === s.answered ? `Every answer came within ${pace} seconds` : `${s.withinPace} of ${s.answered} answers came within ${pace} seconds`;
  const speed = s.averageSeconds < pace * 0.4 ? " You averaged well under the pace; use the time to read each question to the end." : "";
  return `${paceLine}, and ${s.rightWithinPace} of those were right.${speed}`;
}

/** A finished timed drill, kept on the exam state so the study plan knows it was done. */
export interface DrillRecord {
  /** yyyy-mm-dd (Lagos) the drill was finished. */
  on: string;
  subjectId: string;
  /** Seconds a question on the drill clock. */
  seconds: number;
}

/** The most recent drills kept; older ones say nothing the plan needs. */
export const DRILL_RECORDS_KEPT = 20;

/** Adds a finished drill, newest first, keeping the last few. */
export function withDrill(records: readonly DrillRecord[] | undefined, record: DrillRecord): DrillRecord[] {
  return [record, ...(records ?? [])].slice(0, DRILL_RECORDS_KEPT);
}

/** Whether a drill in this subject was finished today: the plan then shows the suggestion as done. */
export function drillDoneOn(records: readonly DrillRecord[] | undefined, subjectId: string, day: string): boolean {
  return (records ?? []).some((r) => r.subjectId === subjectId && r.on === day);
}
