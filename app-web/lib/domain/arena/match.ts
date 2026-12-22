import type { Rng } from "@/lib/domain/utme/random";
import { shuffled } from "@/lib/domain/utme/random";
import { answerLimitMs, closesAfterMs, judgeTime, readingGraceMs } from "./timing";
import type { ArenaMatch, ArenaTurn, DuelOutcome, Gear } from "./types";

/**
 * A match as a sequence of turns, one question each, moved on only by the server with its own clock:
 *   open (stamp shownAt) → answer or run out of time (stamp closedAt) → next.
 * Everything here is pure: the caller passes `now` and a function that says whether an option is right, so the
 * answer key never enters this module.
 */

export const DUEL_SIZE = 8;
export const BEST_SIZE = 10;
/** Fewer questions than this on a topic and it is not offered. */
export const MIN_POOL = 8;
/** Two answer totals this close (in ms) are a draw when the scores are level. */
export const DRAW_WINDOW_MS = 1_000;

export interface TurnSource {
  id: string;
  difficulty: number;
  /** Stem and option text length, for the reading grace. */
  chars: number;
  optionIds: string[];
}

export function buildTurns(questions: TurnSource[], rng: Rng): ArenaTurn[] {
  return questions.map((q) => ({
    questionId: q.id,
    order: shuffled(q.optionIds, rng),
    graceMs: readingGraceMs(q.chars),
    limitMs: answerLimitMs(q.difficulty),
  }));
}

/** The turn to play now: the first not yet closed, or -1 when every turn is closed. */
export function currentIndex(match: Pick<ArenaMatch, "turns">): number {
  return match.turns.findIndex((t) => !t.closedAt);
}

function withTurn(match: ArenaMatch, index: number, turn: ArenaTurn): ArenaMatch {
  return { ...match, turns: match.turns.map((t, i) => (i === index ? turn : t)) };
}

/** Closes the open turn as out of time when its window has passed (the student left or lost the connection). */
export function closeExpired(match: ArenaMatch, now: number): ArenaMatch {
  const i = currentIndex(match);
  if (i === -1) return match;
  const turn = match.turns[i]!;
  if (!turn.shownAt || now <= Date.parse(turn.shownAt) + closesAfterMs(turn)) return match;
  return withTurn(match, i, { ...turn, closedAt: new Date(now).toISOString(), timedOut: true, ms: turn.limitMs, correct: false });
}

/** Shows the current turn: stamps when it was first shown, with any gear chosen for it (a reload keeps the first stamp and gear). */
export function openTurn(match: ArenaMatch, now: number, gear?: Gear): { match: ArenaMatch; index: number } {
  const closed = closeExpired(match, now);
  const index = currentIndex(closed);
  if (index === -1 || closed.submittedAt) return { match: closed, index: -1 };
  const turn = closed.turns[index]!;
  if (turn.shownAt) return { match: closed, index };
  return { match: withTurn(closed, index, { ...turn, ...(gear ? { gear } : {}), shownAt: new Date(now).toISOString() }), index };
}

export type AnswerOutcome =
  | { ok: true; match: ArenaMatch; turn: ArenaTurn; index: number }
  | { ok: false; reason: "finished" | "not-current" | "not-shown" | "bad-option" };

/**
 * Closes the current turn with the student's answer (`null`: they let the time run out). An answer that arrives
 * after the window is treated as no answer. A turn already closed cannot be answered again.
 */
export function answerTurn(match: ArenaMatch, index: number, optionId: string | null, isCorrect: (optionId: string) => boolean, now: number): AnswerOutcome {
  if (match.submittedAt) return { ok: false, reason: "finished" };
  if (index !== currentIndex(match)) return { ok: false, reason: "not-current" };
  const turn = match.turns[index]!;
  if (!turn.shownAt) return { ok: false, reason: "not-shown" };
  if (optionId !== null && !turn.order.includes(optionId)) return { ok: false, reason: "bad-option" };

  const timed = judgeTime(turn, Date.parse(turn.shownAt), now);
  const answered = optionId !== null && timed.inTime;
  const closed: ArenaTurn = {
    ...turn,
    closedAt: new Date(now).toISOString(),
    optionId: answered ? optionId : undefined,
    correct: answered ? isCorrect(optionId) : false,
    ms: answered ? timed.ms : turn.limitMs,
    timedOut: !answered,
  };
  return { ok: true, match: withTurn(match, index, closed), turn: closed, index };
}

export interface Tally {
  score: number;
  ms: number;
}

/** The student's score and time over the closed turns. */
export function playerTally(match: Pick<ArenaMatch, "turns">): Tally {
  return match.turns.reduce((t, turn) => (turn.closedAt ? { score: t.score + (turn.correct ? 1 : 0), ms: t.ms + (turn.ms ?? turn.limitMs) } : t), { score: 0, ms: 0 });
}

/** The opponent's score and time over its first `turns` answers. */
export function botTally(match: Pick<ArenaMatch, "bot">, turns: number): Tally {
  return (match.bot?.turns ?? []).slice(0, turns).reduce((t, b) => ({ score: t.score + (b.correct ? 1 : 0), ms: t.ms + b.ms }), { score: 0, ms: 0 });
}

/** More light wins; level light goes to the quicker side, unless the times are within a second. */
export function duelOutcome(player: Tally, opponent: Tally): DuelOutcome {
  if (player.score !== opponent.score) return player.score > opponent.score ? "win" : "loss";
  if (Math.abs(player.ms - opponent.ms) < DRAW_WINDOW_MS) return "draw";
  return player.ms < opponent.ms ? "win" : "loss";
}

/** How many turns the student has closed. */
export function closedCount(match: Pick<ArenaMatch, "turns">): number {
  return match.turns.filter((t) => t.closedAt).length;
}

/**
 * Leaving part-way: with at least half the questions answered the match stands, the rest counted as blanks (no
 * marks lost, just none gained); with fewer it is set aside, unrated.
 */
export function leaveCounts(match: Pick<ArenaMatch, "turns">): boolean {
  return closedCount(match) * 2 >= match.turns.length;
}

/** Closes every open turn as a blank, for a match being left. */
export function closeRemaining(match: ArenaMatch, now: number): ArenaMatch {
  const at = new Date(now).toISOString();
  return { ...match, turns: match.turns.map((t) => (t.closedAt ? t : { ...t, closedAt: at, timedOut: true, correct: false, ms: t.limitMs })) };
}
