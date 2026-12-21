/**
 * Misconception detection (plan 3.2): a small state machine per misconception a student has been seen to make.
 * Works from whatever catalogue a subject has (`content/subjects/<subject>/misconceptions.json`); nothing here knows
 * about a particular subject. State lives on `StudentProfile.misconceptions`, one entry per misconception ever hit.
 *
 *   noticed ──(2 questions in 14 days, or 1 "very sure")──▶ suspected ──start──▶ checking
 *   checking ──(2+ probes wrong the pattern's way)──▶ confirmed      checking ──(otherwise)──▶ dismissed
 *   confirmed ──(follow-up right on 2 separate days)──▶ resolved     confirmed ──(follow-up wrong)──▶ confirmed
 *   dismissed ──(3 new hits)──▶ suspected                            resolved ──(the usual rule again)──▶ suspected
 */

export const MISCONCEPTION_STATUSES = ["noticed", "suspected", "checking", "confirmed", "resolved", "dismissed"] as const;
export type MisconceptionStatus = (typeof MISCONCEPTION_STATUSES)[number];

/** One time the student chose an option (or predicted a step) that maps to the misconception. */
export interface MisconceptionHit {
  /** Question id, or a worked example id for a prediction. */
  q: string;
  /** yyyy-mm-dd (Lagos). */
  on: string;
  /** How sure the student said they were, when asked. */
  conf?: 1 | 2 | 3;
  /** A worked-example prediction: a weaker hit that only counts alongside a bank question. */
  weak?: true;
}

/** The three-question check while it is under way. Fixed when it starts, so a reload asks the same questions. */
export interface ProbeCheck {
  questionIds: string[];
  answers: Array<{ q: string; ok: boolean; /** Wrong, with the option that maps to this misconception. */ pattern: boolean }>;
  startedOn: string;
}

export interface MisconceptionState {
  status: MisconceptionStatus;
  /** The most recent hits, newest last; at most `HITS_KEPT`. Cleared when the misconception is dismissed or resolved. */
  hits: MisconceptionHit[];
  /** yyyy-mm-dd the current status began. */
  since: string;
  /** Plain words: why the status is what it is. Built by code (explain.ts). */
  reason: string;
  check?: ProbeCheck;
  /** Confirmed: when the next one-question follow-up is due. */
  nextCheckOn?: string;
  /** Confirmed: follow-ups right in a row, each on a different day. Two resolves it. */
  rightInARow?: 0 | 1;
  lastFollowUpOn?: string;
  /** yyyy-mm-dd the fix-it pathway's questions were finished. */
  guidedOn?: string;
  /** "Not now" on the end-of-session card: not offered again before this day. */
  snoozedUntil?: string;
}

export type MisconceptionMap = Record<string, MisconceptionState>;

/** A status change, for the evidence log and the page that shows it. */
export interface StatusChange {
  id: string;
  from: MisconceptionStatus | null;
  to: MisconceptionStatus;
  reason: string;
}

/** Statuses a student can see. `noticed` is internal: a single slip is not a pattern. */
export const VISIBLE_STATUSES: readonly MisconceptionStatus[] = ["suspected", "checking", "confirmed", "resolved", "dismissed"];
