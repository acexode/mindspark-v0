import { currentIndex } from "./match";
import { closesAfterMs } from "./timing";
import type { ArenaMatch, ArenaTurn } from "./types";

/**
 * Two players on one laptop. Both lock in on the same screen, and the browser sends the pair together; who was
 * quicker is the browser's word, which is fine for a game that is never rated or recorded.
 */
export interface VersusPicks {
  a: string | null;
  b: string | null;
  first?: "a" | "b";
}

export type VersusOutcome = { ok: true; match: ArenaMatch; turn: ArenaTurn } | { ok: false };

export function answerVersus(match: ArenaMatch, index: number, picks: VersusPicks, isCorrect: (optionId: string) => boolean, now: number): VersusOutcome {
  if (match.mode !== "versus" || match.submittedAt || index !== currentIndex(match)) return { ok: false };
  const turn = match.turns[index]!;
  if (!turn.shownAt) return { ok: false };
  const inTime = now <= Date.parse(turn.shownAt) + closesAfterMs(turn);
  const take = (id: string | null) => (inTime && id !== null && turn.order.includes(id) ? id : undefined);
  const [a, b] = [take(picks.a), take(picks.b)];
  const versus = { a, b, aRight: a !== undefined && isCorrect(a), bRight: b !== undefined && isCorrect(b), first: a && b ? picks.first : undefined };
  const closed: ArenaTurn = { ...turn, closedAt: new Date(now).toISOString(), correct: versus.aRight, optionId: a, timedOut: !a && !b, ms: 0, versus };
  return { ok: true, turn: closed, match: { ...match, turns: match.turns.map((t, i) => (i === index ? closed : t)) } };
}
