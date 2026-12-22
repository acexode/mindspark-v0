import { describe, expect, it } from "vitest";
import { allowedGear, charges, lightFront, lightTally, turnLight, worthOf } from "./light";
import { cityFor, cityGain, CITIES, gridPercent } from "./grid";
import { inside } from "./nigeria";
import { answerVersus } from "./versus";
import type { ArenaMatch, ArenaTurn, Gear } from "./types";

const AT = "2026-12-22T10:00:00.000Z";
const turn = (correct: boolean | null, extra: Partial<ArenaTurn> = {}): ArenaTurn => ({
  questionId: "q",
  order: ["a", "b", "c", "d"],
  graceMs: 3_000,
  limitMs: 20_000,
  shownAt: AT,
  ...(correct === null ? {} : { closedAt: AT, correct }),
  ...extra,
});
const bot = (answers: boolean[]) => ({ rating: 1000, turns: answers.map((correct) => ({ correct, ms: 5_000 })) });

describe("light", () => {
  it("wins a block for a right answer, two in a storm round, and never takes any for a wrong one", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(worthOf)).toEqual([1, 1, 1, 2, 1, 1, 1, 2]);
    expect(turnLight(turn(true))).toEqual({ you: 1, them: 0 });
    expect(turnLight(turn(false), true)).toEqual({ you: 0, them: 1 });
    expect(lightTally({ turns: [turn(true), turn(false), turn(true, { worth: 2 })], bot: bot([true, false, true]) })).toEqual({ you: 3, them: 3 });
  });

  it("the Inverter blocks Blackout's light and the Generator doubles a right answer, storm included", () => {
    expect(turnLight(turn(true, { gear: "inverter", worth: 2 }), true)).toEqual({ you: 2, them: 0 });
    expect(turnLight(turn(true, { gear: "generator", worth: 2 }), true)).toEqual({ you: 4, them: 2 });
    expect(turnLight(turn(false, { gear: "generator" }), true)).toEqual({ you: 0, them: 1 });
  });

  it("charges after two right in a row, holds at most two, and gear spends one", () => {
    expect(charges([turn(true)])).toEqual({ ready: 0, run: 1 });
    expect(charges([turn(true), turn(true)])).toEqual({ ready: 1, run: 0 });
    expect(charges([turn(true), turn(false), turn(true)])).toEqual({ ready: 0, run: 1 });
    expect(charges(Array.from({ length: 8 }, () => turn(true)))).toEqual({ ready: 2, run: 0 });
    expect(charges([turn(true), turn(true), turn(null, { gear: "inverter" })])).toEqual({ ready: 0, run: 0 });
  });

  it("gives gear only when there is a charge for it", () => {
    const want: Gear = "generator";
    expect(allowedGear([turn(true)], want)).toBeUndefined();
    expect(allowedGear([turn(true), turn(true)], want)).toBe("generator");
    expect(allowedGear([turn(true), turn(true)], undefined)).toBeUndefined();
  });

  it("puts the edge of the light in the middle when level, and keeps it on screen", () => {
    expect(lightFront(0, 0)).toBe(0.5);
    expect(lightFront(3, 1)).toBeGreaterThan(0.5);
    expect(lightFront(20, 0)).toBeLessThan(1);
    expect(lightFront(10, 0, { total: 10 })).toBe(1);
  });
});

describe("the map", () => {
  it("gives every topic of a subject its own city, spread along the route", () => {
    for (const count of [6, 7, 8, 11, 15, 16, 19, 20]) {
      const ids = Array.from({ length: count }, (_, i) => cityFor(i, count).id);
      expect(new Set(ids).size).toBe(count);
      expect(ids[0]).toBe("lagos");
    }
    expect(new Set(CITIES.map((c) => c.id)).size).toBe(CITIES.length);
  });

  it("puts every city inside the country's outline", () => {
    expect(CITIES.filter((c) => !inside(c.lon, c.lat)).map((c) => c.id)).toEqual([]);
    expect(inside(0, 0)).toBe(false);
  });

  it("restores a city in two strong wins, and still pays for a loss", () => {
    expect(cityGain("duel", 6, true) * 2).toBeGreaterThanOrEqual(100);
    expect(cityGain("duel", 3, false)).toBe(12);
    expect(cityGain("versus", 8, true)).toBe(0);
  });

  it("averages a subject's light over all its topics", () => {
    expect(gridPercent({ x: { light: 100, wins: 2, at: AT } }, ["x", "y"])).toBe(50);
    expect(gridPercent({}, [])).toBe(0);
  });
});

describe("two players", () => {
  const match = (): ArenaMatch => ({ id: "m", mode: "versus", subjectId: "s", topicId: "s.t", classLevel: "SS2", startedAt: AT, deadline: AT, turns: [turn(null), turn(null)] });
  const now = Date.parse(AT) + 6_000;
  const right = (id: string) => id === "a";

  it("pays both for a right answer and the quicker one a block more", () => {
    const out = answerVersus(match(), 0, { a: "a", b: "a", first: "b" }, right, now);
    if (!out.ok) throw new Error("refused");
    expect(turnLight(out.turn)).toEqual({ you: 1, them: 2 });
  });

  it("pays only the player who was right, however quick the other was", () => {
    const out = answerVersus(match(), 0, { a: "c", b: "a", first: "a" }, right, now);
    if (!out.ok) throw new Error("refused");
    expect(turnLight(out.turn)).toEqual({ you: 0, them: 1 });
  });

  it("refuses a turn that is not current, and ignores picks after the window", () => {
    expect(answerVersus(match(), 1, { a: "a", b: "a" }, right, now).ok).toBe(false);
    const late = answerVersus(match(), 0, { a: "a", b: "a", first: "a" }, right, now + 60_000);
    expect(late.ok && turnLight(late.turn)).toEqual({ you: 0, them: 0 });
  });
});
