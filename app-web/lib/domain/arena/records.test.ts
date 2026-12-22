import { describe, expect, it } from "vitest";
import { beats, finishMatch } from "./records";
import { EMPTY_ARENA, readArena, type ArenaMatch, type ArenaTurn } from "./types";

const AT = "2026-12-22T10:00:00.000Z";

function turns(results: Array<boolean | null>, ms = 5_000): ArenaTurn[] {
  return results.map((r, i) => ({
    questionId: `q${i}`,
    order: ["a", "b", "c", "d"],
    graceMs: 3_000,
    limitMs: 30_000,
    shownAt: AT,
    closedAt: r === null ? undefined : AT,
    correct: r ?? undefined,
    ms: r === null ? undefined : ms,
    timedOut: r === null ? undefined : false,
  }));
}

const base = (extra: Partial<ArenaMatch>): ArenaMatch => ({
  id: "m1",
  mode: "duel",
  subjectId: "sec.mathematics",
  topicId: "sec.mathematics.algebra",
  classLevel: "SS2",
  startedAt: AT,
  deadline: AT,
  turns: turns([true, true, false, true]),
  ...extra,
});

describe("finishing a duel", () => {
  const bot = (correct: boolean[]) => ({ rating: 1000, turns: correct.map((c) => ({ correct: c, ms: 6_000 })) });

  it("rates a win, records the result and keeps the change on the recent list", () => {
    const { match, arena } = finishMatch(base({ bot: bot([true, false, false, true]), playerRating: 1000, subjectStart: 1000 }), EMPTY_ARENA, AT);
    expect(match.submittedAt).toBe(AT);
    expect(match.result).toMatchObject({ score: 3, total: 4, opponentScore: 2, outcome: "win", ratingBefore: 1000, ratingAfter: 1020 });
    expect(arena.ratings["sec.mathematics"]).toMatchObject({ rating: 1020, games: 1, wins: 1 });
    expect(arena.recent[0]).toMatchObject({ matchId: "m1", outcome: "win", ratingChange: 20 });
  });

  it("starts from the existing subject rating, not the start value", () => {
    const existing = { ...EMPTY_ARENA, ratings: { "sec.mathematics": { rating: 1200, games: 20, wins: 10, draws: 0, losses: 10, peak: 1250, lastAt: AT } } };
    const { arena } = finishMatch(base({ bot: bot([true, true, true, true]), playerRating: 1200, subjectStart: 1000 }), existing, AT);
    expect(arena.ratings["sec.mathematics"]!.rating).toBe(1182);
  });

  it("sets aside a duel left early: no rating, no recent entry", () => {
    const left = base({ turns: turns([true, null, null, null]), bot: bot([true, true, true, true]), playerRating: 1000 });
    const { match, arena } = finishMatch(left, EMPTY_ARENA, AT, true);
    expect(match.result?.abandoned).toBe(true);
    expect(arena).toEqual(EMPTY_ARENA);
  });
});

describe("personal bests", () => {
  it("keeps the first run, then only a better one, counting every run", () => {
    const first = finishMatch(base({ mode: "best" }), EMPTY_ARENA, AT);
    expect(first.match.result?.newBest).toBe(true);
    expect(first.arena.bests["sec.mathematics.algebra"]).toMatchObject({ score: 3, runs: 1 });

    const worse = finishMatch(base({ id: "m2", mode: "best", turns: turns([true, false, false, false]) }), first.arena, AT);
    expect(worse.match.result).toMatchObject({ newBest: false, previousBest: { score: 3, total: 4 } });
    expect(worse.arena.bests["sec.mathematics.algebra"]).toMatchObject({ score: 3, runs: 2, matchId: "m1" });

    const quicker = finishMatch(base({ id: "m3", mode: "best", turns: turns([true, true, false, true], 2_000) }), worse.arena, AT);
    expect(quicker.match.result?.newBest).toBe(true);
    expect(quicker.arena.bests["sec.mathematics.algebra"]).toMatchObject({ score: 3, ms: 8_000, runs: 3, matchId: "m3" });
  });

  it("compares by score first, then time", () => {
    expect(beats({ score: 5, ms: 90_000 }, { score: 4, ms: 10_000 })).toBe(true);
    expect(beats({ score: 4, ms: 10_000 }, { score: 4, ms: 10_000 })).toBe(false);
    expect(beats({ score: 0, ms: 0 }, undefined)).toBe(true);
  });

  it("does not let a duel set a personal best", () => {
    const { arena } = finishMatch(base({ bot: { rating: 1000, turns: [] }, playerRating: 1000 }), EMPTY_ARENA, AT);
    expect(arena.bests).toEqual({});
  });
});

describe("the weekly card", () => {
  const weekly = (id: string, results: boolean[]) => base({ id, mode: "weekly", topicId: undefined, week: "2026-W52", setCode: "ABC-DEF", turns: turns(results) });

  it("puts the first finished attempt on the card and counts later ones as practice", () => {
    const first = finishMatch(weekly("w1", [true, false, true, false]), EMPTY_ARENA, AT);
    expect(first.match.result?.counted).toBe(true);
    const second = finishMatch(weekly("w2", [true, true, true, true]), first.arena, AT);
    expect(second.match.result?.counted).toBe(false);
    expect(second.arena.weekly["2026-W52:sec.mathematics"]).toMatchObject({ score: 2, attempts: 2, matchId: "w1", setCode: "ABC-DEF" });
  });
});

describe("reading stored state", () => {
  it("copes with nothing, junk and a partial block", () => {
    expect(readArena(undefined)).toEqual(EMPTY_ARENA);
    expect(readArena("x")).toEqual(EMPTY_ARENA);
    expect(readArena({ ratings: { a: 1 }, recent: "no" })).toEqual({ ...EMPTY_ARENA, ratings: { a: 1 } });
  });
});
