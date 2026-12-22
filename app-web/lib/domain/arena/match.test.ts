import { describe, expect, it } from "vitest";
import { seededRng } from "@/lib/domain/utme/random";
import { answerTurn, botTally, buildTurns, closeExpired, closeRemaining, currentIndex, duelOutcome, leaveCounts, openTurn, playerTally } from "./match";
import { closesAfterMs, judgeTime, LATE_SLACK_MS, readingGraceMs } from "./timing";
import type { ArenaMatch } from "./types";

const T0 = Date.parse("2026-12-22T10:00:00Z");
const right = (id: string) => id === "b";

function match(n = 3): ArenaMatch {
  const turns = buildTurns(
    Array.from({ length: n }, (_, i) => ({ id: `q${i}`, difficulty: 2, chars: 60, optionIds: ["a", "b", "c", "d"] })),
    seededRng("m"),
  );
  return { id: "m", mode: "duel", subjectId: "sec.mathematics", classLevel: "SS2", startedAt: new Date(T0).toISOString(), deadline: new Date(T0 + 3_600_000).toISOString(), turns };
}

describe("timing and grace", () => {
  it("gives a longer question more reading time, within bounds", () => {
    expect(readingGraceMs(40)).toBe(3_000);
    expect(readingGraceMs(300)).toBeGreaterThan(readingGraceMs(150));
    expect(readingGraceMs(5_000)).toBe(8_000);
  });

  it("does not count the reading grace against the student, and caps the time at the limit", () => {
    const turn = { graceMs: 3_000, limitMs: 30_000 };
    expect(judgeTime(turn, T0, T0 + 2_000)).toEqual({ inTime: true, ms: 0 });
    expect(judgeTime(turn, T0, T0 + 10_000)).toEqual({ inTime: true, ms: 7_000 });
    expect(judgeTime(turn, T0, T0 + 33_000 + LATE_SLACK_MS)).toEqual({ inTime: true, ms: 30_000 });
    expect(judgeTime(turn, T0, T0 + 33_001 + LATE_SLACK_MS)).toEqual({ inTime: false, ms: 30_000 });
  });

  it("shuffles option order from the seed, the same way every time", () => {
    expect(match().turns.map((t) => t.order)).toEqual(match().turns.map((t) => t.order));
    expect(match().turns[0]!.order.sort()).toEqual(["a", "b", "c", "d"]);
  });
});

describe("turns", () => {
  it("stamps the first showing and keeps it on a reload", () => {
    const first = openTurn(match(), T0);
    expect(first.index).toBe(0);
    expect(first.match.turns[0]!.shownAt).toBe(new Date(T0).toISOString());
    const again = openTurn(first.match, T0 + 5_000);
    expect(again.match.turns[0]!.shownAt).toBe(new Date(T0).toISOString());
  });

  it("grades a right answer with the server's time and moves on", () => {
    const { match: m } = openTurn(match(), T0);
    const out = answerTurn(m, 0, "b", right, T0 + 8_000);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.turn).toMatchObject({ optionId: "b", correct: true, ms: 8_000 - m.turns[0]!.graceMs, timedOut: false });
    expect(currentIndex(out.match)).toBe(1);
  });

  it("refuses a second answer to a closed turn, an unshown turn and an option that is not there", () => {
    const { match: m } = openTurn(match(), T0);
    const out = answerTurn(m, 0, "a", right, T0 + 4_000);
    if (!out.ok) throw new Error("expected ok");
    expect(answerTurn(out.match, 0, "b", right, T0 + 5_000)).toEqual({ ok: false, reason: "not-current" });
    expect(answerTurn(out.match, 1, "b", right, T0 + 5_000)).toEqual({ ok: false, reason: "not-shown" });
    const opened = openTurn(out.match, T0 + 6_000).match;
    expect(answerTurn(opened, 1, "z", right, T0 + 7_000)).toEqual({ ok: false, reason: "bad-option" });
  });

  it("treats an answer after the window as no answer, with no mark lost", () => {
    const { match: m } = openTurn(match(), T0);
    const late = T0 + closesAfterMs(m.turns[0]!) + 1;
    const out = answerTurn(m, 0, "b", right, late);
    if (!out.ok) throw new Error("expected ok");
    expect(out.turn).toMatchObject({ correct: false, timedOut: true, optionId: undefined });
    expect(playerTally(out.match).score).toBe(0);
  });

  it("closes a turn left open past its window when the match is next touched", () => {
    const { match: m } = openTurn(match(), T0);
    expect(currentIndex(closeExpired(m, T0 + 1_000))).toBe(0);
    const later = openTurn(m, T0 + closesAfterMs(m.turns[0]!) + 10);
    expect(later.index).toBe(1);
    expect(later.match.turns[0]!.timedOut).toBe(true);
  });
});

describe("scores and outcomes", () => {
  it("wins on more right answers, then on time, and calls near-equal times a draw", () => {
    expect(duelOutcome({ score: 5, ms: 99_000 }, { score: 4, ms: 10_000 })).toBe("win");
    expect(duelOutcome({ score: 4, ms: 50_000 }, { score: 4, ms: 60_000 })).toBe("win");
    expect(duelOutcome({ score: 4, ms: 60_000 }, { score: 4, ms: 50_000 })).toBe("loss");
    expect(duelOutcome({ score: 4, ms: 50_000 }, { score: 4, ms: 50_800 })).toBe("draw");
  });

  it("counts the opponent only up to the turns played", () => {
    const m = { ...match(), bot: { rating: 1000, turns: [{ correct: true, ms: 5_000 }, { correct: false, ms: 6_000 }, { correct: true, ms: 7_000 }] } };
    expect(botTally(m, 2)).toEqual({ score: 1, ms: 11_000 });
    expect(botTally(m, 3)).toEqual({ score: 2, ms: 18_000 });
  });

  it("lets a match stand when left after half the questions, with the rest as blanks", () => {
    let m = match(4);
    for (let i = 0; i < 2; i++) {
      m = openTurn(m, T0 + i * 10_000).match;
      const out = answerTurn(m, i, "b", right, T0 + i * 10_000 + 4_000);
      if (!out.ok) throw new Error("expected ok");
      m = out.match;
    }
    expect(leaveCounts(m)).toBe(true);
    const closed = closeRemaining(m, T0 + 60_000);
    expect(currentIndex(closed)).toBe(-1);
    expect(playerTally(closed).score).toBe(2);
    expect(leaveCounts(match(4))).toBe(false);
  });
});
