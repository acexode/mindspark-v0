import { botTally, duelOutcome, leaveCounts, playerTally } from "./match";
import { applyDuel } from "./rating";
import { weeklyKey } from "./week";
import { RECENT_KEPT, WEEKLY_KEPT, type ArenaMatch, type ArenaRecent, type ArenaState, type MatchResult, type PersonalBest } from "./types";

/**
 * What a finished match means, and what it changes on the profile: a duel moves the subject rating, a run on a topic
 * may set a personal best, and the first finished weekly attempt goes on the card. Pure: `finishMatch` takes the
 * match with every turn closed and the arena state, and returns both changed. Called once per match (the server
 * checks `submittedAt` first).
 */

/** Most right first, then the shorter time. */
export function beats(run: { score: number; ms: number }, best: { score: number; ms: number } | undefined): boolean {
  if (!best) return true;
  return run.score > best.score || (run.score === best.score && run.ms < best.ms);
}

export interface Finished {
  match: ArenaMatch;
  arena: ArenaState;
}

export function finishMatch(match: ArenaMatch, arena: ArenaState, at: string, left = false): Finished {
  const total = match.turns.length;
  const player = playerTally(match);
  const abandoned = left && !leaveCounts(match);
  const result: MatchResult = { score: player.score, total, ms: player.ms };
  const recent: ArenaRecent = { matchId: match.id, mode: match.mode, subjectId: match.subjectId, topicId: match.topicId, score: player.score, total, at };
  let next: ArenaState = arena;

  if (abandoned) {
    result.abandoned = true;
  } else if (match.mode === "duel" && match.bot) {
    const opponent = botTally(match, total);
    const outcome = duelOutcome(player, opponent);
    const before = arena.ratings[match.subjectId]?.rating ?? match.subjectStart ?? match.playerRating ?? 1000;
    const rating = applyDuel(arena.ratings[match.subjectId], before, match.playerRating ?? before, match.bot.rating, outcome, at);
    Object.assign(result, { opponentScore: opponent.score, opponentMs: opponent.ms, outcome, ratingBefore: before, ratingAfter: rating.rating });
    Object.assign(recent, { opponentScore: opponent.score, outcome, ratingChange: rating.rating - before });
    next = { ...next, ratings: { ...next.ratings, [match.subjectId]: rating } };
  }

  // Only personal-best runs compete for the best: a duel is a different length and a different kind of pressure.
  if (!abandoned && match.topicId && match.mode === "best") {
    const previous = arena.bests[match.topicId];
    const better = beats(player, previous);
    if (previous) result.previousBest = { score: previous.score, total: previous.total, ms: previous.ms };
    result.newBest = better;
    const kept: PersonalBest = better
      ? { score: player.score, total, ms: player.ms, at, runs: (previous?.runs ?? 0) + 1, matchId: match.id }
      : { ...previous!, runs: previous!.runs + 1 };
    next = { ...next, bests: { ...next.bests, [match.topicId]: kept } };
  }

  if (!abandoned && match.mode === "weekly" && match.week) {
    const key = weeklyKey(match.week, match.subjectId);
    const entry = arena.weekly[key];
    result.counted = !entry;
    const weekly = entry
      ? { ...entry, attempts: entry.attempts + 1 }
      : { week: match.week, subjectId: match.subjectId, classLevel: match.classLevel, setCode: match.setCode ?? "", score: player.score, total, ms: player.ms, at, matchId: match.id, attempts: 1 };
    next = { ...next, weekly: trimWeekly({ ...next.weekly, [key]: weekly }) };
  }

  if (!abandoned) next = { ...next, recent: [recent, ...next.recent.filter((r) => r.matchId !== match.id)].slice(0, RECENT_KEPT) };
  return { match: { ...match, submittedAt: at, result }, arena: next };
}

/** Keeps the newest WEEKLY_KEPT weekly entries (week ids sort as text). */
function trimWeekly(weekly: ArenaState["weekly"]): ArenaState["weekly"] {
  const keys = Object.keys(weekly);
  if (keys.length <= WEEKLY_KEPT) return weekly;
  const keep = new Set(keys.sort().slice(-WEEKLY_KEPT));
  return Object.fromEntries(Object.entries(weekly).filter(([k]) => keep.has(k)));
}
