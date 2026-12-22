import { describe, expect, it } from "vitest";
import { lagosWeek, pastWeeks, setCode, weekById, weekLabel, weeklySeed, weeklySet, WEEKLY_SIZE, type WeeklyCandidate } from "./week";

const pool: WeeklyCandidate[] = Array.from({ length: 120 }, (_, i) => ({
  id: `sec.mathematics.t${i % 10}.s.q${String(i).padStart(3, "0")}`,
  topicId: `sec.mathematics.t${i % 10}`,
  difficulty: (i % 3) + 1,
}));

describe("the Lagos week", () => {
  it("names ISO weeks, Monday to Sunday", () => {
    expect(lagosWeek(new Date("2026-12-22T10:00:00Z"))).toEqual({ id: "2026-W52", start: "2026-12-21", end: "2026-12-27" });
    // 1 January 2027 is a Friday: still week 53 of 2026.
    expect(lagosWeek(new Date("2027-01-01T10:00:00Z")).id).toBe("2026-W53");
    expect(lagosWeek(new Date("2027-01-04T10:00:00Z")).id).toBe("2027-W01");
  });

  it("turns at midnight in Lagos, not UTC", () => {
    // 23:30 UTC on Sunday 27 December is 00:30 on Monday 28 December in Lagos (UTC+1).
    expect(lagosWeek(new Date("2026-12-27T22:30:00Z")).id).toBe("2026-W52");
    expect(lagosWeek(new Date("2026-12-27T23:30:00Z")).id).toBe("2026-W53");
  });

  it("labels a week in words", () => {
    expect(weekLabel({ id: "2026-W52", start: "2026-12-21", end: "2026-12-27" })).toBe("Week 52 · 21 to 27 December 2026");
    expect(weekLabel({ id: "2026-W53", start: "2026-12-28", end: "2027-01-03" })).toBe("Week 53 · 28 December 2026 to 3 January 2027");
  });
});

describe("the weekly set", () => {
  const seed = weeklySeed("2026-W52", "sec.mathematics", "SS2");

  it("is the same for everyone in a week, whatever order the bank was read in", () => {
    const a = weeklySet(pool, seed);
    const b = weeklySet([...pool].reverse(), seed);
    expect(a).toEqual(b);
    expect(a).toHaveLength(WEEKLY_SIZE);
    expect(new Set(a).size).toBe(WEEKLY_SIZE);
  });

  it("changes the next week, and differs by subject and class", () => {
    const a = weeklySet(pool, seed);
    expect(weeklySet(pool, weeklySeed("2026-W53", "sec.mathematics", "SS2"))).not.toEqual(a);
    expect(weeklySet(pool, weeklySeed("2026-W52", "sec.mathematics", "SS3"))).not.toEqual(a);
  });

  it("mixes three easy, six medium and three hard, easiest first, at most two per topic", () => {
    const ids = weeklySet(pool, seed);
    const chosen = ids.map((id) => pool.find((q) => q.id === id)!);
    const count = (d: number) => chosen.filter((q) => q.difficulty === d).length;
    expect([count(1), count(2), count(3)]).toEqual([3, 6, 3]);
    expect(chosen.map((q) => q.difficulty)).toEqual([...chosen.map((q) => q.difficulty)].sort());
    const perTopic = new Map<string, number>();
    for (const q of chosen) perTopic.set(q.topicId, (perTopic.get(q.topicId) ?? 0) + 1);
    expect(Math.max(...perTopic.values())).toBeLessThanOrEqual(2);
  });

  it("fills from what there is when a level is short, and returns the whole pool when it is small", () => {
    const easyOnly = pool.filter((q) => q.difficulty === 1);
    expect(weeklySet(easyOnly, seed)).toHaveLength(WEEKLY_SIZE);
    expect(weeklySet(pool.slice(0, 5), seed)).toHaveLength(5);
  });
});

describe("set codes", () => {
  it("are short, stable and differ between sets", () => {
    const ids = ["a", "b", "c"];
    expect(setCode(ids)).toMatch(/^[A-Z2-9]{3}-[A-Z2-9]{3}$/);
    expect(setCode(ids)).toBe(setCode([...ids]));
    expect(setCode(ids)).not.toBe(setCode(["a", "c", "b"]));
    expect(setCode(ids)).not.toMatch(/[01OI]/);
  });
});

describe("past weeks", () => {
  it.each(["2026-W01", "2026-W52", "2026-W53", "2027-W01"])("finds %s again from its id", (id) => expect(weekById(id).id).toBe(id));

  it("lists the weeks before this one, newest first, and never this one", () => {
    const card = (week: string, subjectId: string, day: string) => ({ week, subjectId, at: `2026-12-${day}T10:00:00Z` });
    const entries = Object.fromEntries([card("2026-W50", "a", "08"), card("2026-W51", "b", "16"), card("2026-W51", "a", "15"), card("2026-W52", "a", "22")].map((e) => [`${e.week}:${e.subjectId}`, e]));
    const past = pastWeeks(entries, "2026-W52");
    expect(past.map((w) => [w.week.id, w.cards.map((c) => c.subjectId)])).toEqual([["2026-W51", ["a", "b"]], ["2026-W50", ["a"]]]);
    expect(pastWeeks(entries, "2026-W52", 1)).toHaveLength(1);
    expect(pastWeeks({}, "2026-W52")).toEqual([]);
  });
});
