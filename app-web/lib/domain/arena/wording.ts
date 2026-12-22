import { formatClock } from "./timing";
import type { ArenaMode, MatchResult } from "./types";

/** The result screen's headline and the line under it, worded by code so the tone stays calm and exact. */
export interface ResultWords {
  title: string;
  line: string;
  tone: "good" | "even" | "plain";
}

export function resultWords(mode: ArenaMode, r: MatchResult, opponent: string): ResultWords {
  if (r.abandoned) {
    return { title: "Match set aside", line: "Fewer than half the questions were answered, so nothing was rated. The answers you gave still count as practice.", tone: "plain" };
  }
  const time = formatClock(r.ms);
  if (mode === "duel") {
    // Light decides a battle; a match from before light was kept has only the number right.
    const you = r.light ?? r.score;
    const them = r.opponentLight ?? r.opponentScore ?? 0;
    const level = you === them;
    const title =
      r.outcome === "draw"
        ? `A draw, ${you} each`
        : level
          ? `${r.outcome === "win" ? "You" : opponent} won on time, ${you} each`
          : r.outcome === "win"
            ? `You won, ${you} to ${them}`
            : `${opponent} won, ${them} to ${you}`;
    const why = level && r.outcome !== "draw" ? (r.outcome === "win" ? "Level on light; you were quicker. " : `Level on light; ${opponent} was quicker. `) : "";
    const change = r.ratingBefore !== undefined && r.ratingAfter !== undefined ? ratingLine(r.ratingBefore, r.ratingAfter) : "";
    return { title, line: `${why}${change}`.trim(), tone: r.outcome === "win" ? "good" : r.outcome === "draw" ? "even" : "plain" };
  }
  if (mode === "versus") {
    const [a, b] = [r.light ?? 0, r.opponentLight ?? 0];
    const title = r.outcome === "draw" ? `A draw, ${a} each` : `Player ${r.outcome === "win" ? 1 : 2} lit the city, ${Math.max(a, b)} to ${Math.min(a, b)}`;
    return { title, line: `Player 1 got ${r.score} of ${r.total} right, player 2 got ${r.opponentScore ?? 0}.`, tone: r.outcome === "draw" ? "even" : "good" };
  }
  if (mode === "best") {
    const p = r.previousBest;
    if (r.newBest && !p) return { title: `${r.score} of ${r.total} in ${time}`, line: "Your first run on this topic. That is the score to beat next time.", tone: "good" };
    if (r.newBest && p) {
      const how = r.score > p.score ? `${r.score - p.score} more right than before` : `${formatClock(p.ms - r.ms)} quicker than before`;
      return { title: "A new personal best", line: `${r.score} of ${r.total} in ${time}: ${how}.`, tone: "good" };
    }
    return { title: `${r.score} of ${r.total} in ${time}`, line: p ? `Your best stays at ${p.score} of ${p.total} in ${formatClock(p.ms)}.` : "", tone: "plain" };
  }
  return r.counted
    ? { title: `${r.score} of ${r.total} in ${time}`, line: "This is the score on your card for the week. Later attempts are practice and do not change it.", tone: "good" }
    : { title: `${r.score} of ${r.total} in ${time}`, line: "A practice run: your card keeps your first attempt this week.", tone: "plain" };
}

export function ratingLine(before: number, after: number): string {
  const d = after - before;
  return d === 0 ? `Rating unchanged at ${after}.` : `Rating ${before} to ${after} (${d > 0 ? "+" : "−"}${Math.abs(d)}).`;
}
