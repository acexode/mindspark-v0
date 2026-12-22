/**
 * The clock for one question. Each question opens with a reading grace (longer for a longer question) before the
 * answer time starts, so a slow reader is not beaten by the clock rather than the maths. An answer given during the
 * grace counts as instant. The server owns every time: the browser only draws them.
 */

export const GRACE_MIN_MS = 3_000;
export const GRACE_MAX_MS = 8_000;
/** Characters a student can read in the base grace; each one beyond adds READ_MS_PER_CHAR. */
const GRACE_FREE_CHARS = 80;
const READ_MS_PER_CHAR = 22;

export const LIMIT_MS: Record<1 | 2 | 3, number> = { 1: 20_000, 2: 30_000, 3: 40_000 };
/** An answer this late after the limit is still accepted: it covers a slow connection, not extra thinking time. */
export const LATE_SLACK_MS = 2_500;

export function readingGraceMs(chars: number): number {
  const ms = GRACE_MIN_MS + Math.max(0, chars - GRACE_FREE_CHARS) * READ_MS_PER_CHAR;
  return Math.round(Math.min(GRACE_MAX_MS, ms) / 100) * 100;
}

export function answerLimitMs(difficulty: number): number {
  return LIMIT_MS[(difficulty === 1 || difficulty === 3 ? difficulty : 2) as 1 | 2 | 3];
}

export interface TurnClock {
  graceMs: number;
  limitMs: number;
}

/** When a turn's answer must have arrived by, counted from when it was shown. */
export function closesAfterMs(turn: TurnClock): number {
  return turn.graceMs + turn.limitMs + LATE_SLACK_MS;
}

export type Timed = { inTime: true; ms: number } | { inTime: false; ms: number };

/**
 * Judges an answer's time from the server's two stamps. `ms` is the answer time after the grace, never below 0 and
 * never above the limit (a late answer shows as the full limit).
 */
export function judgeTime(turn: TurnClock, shownAt: number, answeredAt: number): Timed {
  const elapsed = Math.max(0, answeredAt - shownAt);
  const ms = Math.min(turn.limitMs, Math.max(0, elapsed - turn.graceMs));
  return elapsed <= closesAfterMs(turn) ? { inTime: true, ms } : { inTime: false, ms: turn.limitMs };
}

/** Whole-match ceiling, for the store's deadline: every turn at its slowest, plus time to read results between. */
export function matchDurationMs(turns: TurnClock[]): number {
  const BETWEEN_MS = 90_000;
  return turns.reduce((sum, t) => sum + closesAfterMs(t) + BETWEEN_MS, 0);
}

/** "1:05" from milliseconds. */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** "12.4 s" for one answer. */
export function formatSeconds(ms: number): string {
  return `${(Math.max(0, ms) / 1000).toFixed(1)} s`;
}
