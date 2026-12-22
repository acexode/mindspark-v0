import { describe, expect, it } from "vitest";
import { buildDailySet, questionsForMinutes, type PlanLine } from "./plan";
import { promiseStatus } from "./promise";
import { minutesFor, scorePaper } from "./scoring";
import type { QuestionRef, SubjectTarget } from "./types";

const lines: PlanLine[] = [
  { lineId: "utme.e.a", subjectId: "easy1", title: "Easy A", weight: 20 },
  { lineId: "utme.e.b", subjectId: "easy2", title: "Easy B", weight: 20 },
  { lineId: "utme.h.a", subjectId: "hard1", title: "Hard A", weight: 20 },
  { lineId: "utme.h.b", subjectId: "hard2", title: "Hard B", weight: 20 },
];
const targets: SubjectTarget[] = [
  { subjectId: "easy1", band: "easy", target: 72, reason: "" },
  { subjectId: "easy2", band: "easy", target: 68, reason: "" },
  { subjectId: "hard1", band: "hard", target: 42, reason: "" },
  { subjectId: "hard2", band: "hard", target: 42, reason: "" },
];
const pool: Record<string, QuestionRef[]> = Object.fromEntries(
  lines.map((l) => [l.lineId, Array.from({ length: 40 }, (_, i) => ({ id: `${l.lineId}.q${i}`, subtopicId: "s", lineId: l.lineId, difficulty: ((i % 3) + 1) as 1 | 2 | 3, optionCount: 4 }))]),
);
const base = { today: "2027-01-10", targets, lines, stats: {}, pool, answered: new Set<string>(), reviewDue: [], minutes: 45 };

describe("buildDailySet", () => {
  it("sizes the set from the minutes available", () => {
    expect(questionsForMinutes(45)).toBe(36);
    expect(questionsForMinutes(1)).toBe(10);
  });

  it("puts most of a phase 1 day into the easy pair", () => {
    const set = buildDailySet({ ...base, phase: 1 });
    const easy = set.questionIds.filter((id) => id.startsWith("utme.e")).length;
    expect(set.questionIds).toHaveLength(36);
    expect(easy / 36).toBeGreaterThan(0.8);
    expect(set.questionIds.some((id) => id.startsWith("utme.h"))).toBe(true);
  });

  it("offers the coach's timed drill as one item and makes room for it in the day", () => {
    const drill = { kind: "sinks" as const, subjectId: "hard1", seconds: 45, count: 10, minutes: 11, reason: "Your last mock: 9 questions took 2 minutes or more each.", sessionId: "m1" };
    const set = buildDailySet({ ...base, phase: 1, drill });
    expect(set.drill).toEqual(drill);
    expect(set.questionIds).toHaveLength(questionsForMinutes(45 - 11));
    expect(buildDailySet({ ...base, phase: 1, drill: null }).drill).toBeUndefined();
  });

  it("keeps a drill done today on the plan, marked done, without taking time from the day", () => {
    const drill = { kind: "sinks" as const, subjectId: "hard1", seconds: 45, count: 10, minutes: 11, reason: "Your last mock: slow.", sessionId: "m1", doneToday: true };
    const set = buildDailySet({ ...base, phase: 1, drill });
    expect(set.drill?.doneToday).toBe(true);
    expect(set.questionIds).toHaveLength(questionsForMinutes(45));
  });

  it("shifts to the hard pair in phase 2, starting with easier questions", () => {
    const set = buildDailySet({ ...base, phase: 2 });
    const hard = set.questionIds.filter((id) => id.startsWith("utme.h"));
    expect(hard.length / 36).toBeGreaterThan(0.6);
    const difficulties = hard.map((id) => Number(id.split(".q")[1]) % 3 + 1);
    expect(difficulties.filter((d) => d === 3).length).toBe(0);
  });

  it("gives due reviews up to 30% of the set, first", () => {
    const reviewDue = Array.from({ length: 20 }, (_, i) => `rev${i}`);
    const set = buildDailySet({ ...base, phase: 3, reviewDue });
    expect(set.reviewCount).toBe(10);
    expect(set.questionIds.slice(0, 10)).toEqual(reviewDue.slice(0, 10));
    expect(set.focus.length).toBeGreaterThan(0);
    expect(set.focus[0].reason).toMatch(/not tried it yet/);
  });

  it("is the same set on reload", () => {
    expect(buildDailySet({ ...base, phase: 1 }).questionIds).toEqual(buildDailySet({ ...base, phase: 1 }).questionIds);
  });
});

describe("promiseStatus", () => {
  const mock = (score: number, at: string) => ({ id: at, kind: "full" as const, at, perSubject: {}, score, secondsUsed: 7000 });

  it("starts by explaining the condition", () => {
    expect(promiseStatus({ mocks: [], planDays: {} }, "2027-01-10").state).toBe("not-started");
  });

  it("is on track only with two 210+ mocks and 80% of the plan done", () => {
    const planDays = { "2027-01-05": { assigned: 30, done: 30 }, "2027-01-06": { assigned: 30, done: 20 } };
    const s = promiseStatus({ mocks: [mock(215, "2027-01-03"), mock(222, "2027-01-09")], planDays }, "2027-01-10");
    expect(s.state).toBe("on-track");
    expect(s.lastTwo).toEqual([222, 215]);
  });

  it("names what is still missing", () => {
    const s = promiseStatus({ mocks: [mock(201, "2027-01-09")], planDays: { "2027-01-09": { assigned: 30, done: 30 } } }, "2027-01-10");
    expect(s.state).toBe("building");
    expect(s.message).toMatch(/two full mocks in a row/);
  });
});

describe("scoring", () => {
  it("scores each subject out of 100 with no deduction for wrong answers", () => {
    const sections = [
      { subjectId: "eng", questionIds: Array.from({ length: 60 }, (_, i) => `e${i}`) },
      { subjectId: "mat", questionIds: Array.from({ length: 40 }, (_, i) => `m${i}`) },
    ];
    const correct = new Set([...sections[0].questionIds.slice(0, 45), ...sections[1].questionIds.slice(0, 20)]);
    const score = scorePaper(sections, correct, new Set([...correct, "e50"]));
    expect(score.perSubject.eng.score).toBe(75);
    expect(score.perSubject.mat.score).toBe(50);
    expect(score.total).toBe(125);
    expect(score.answered).toBe(66);
  });

  it("pro-rates time for a shorter paper", () => {
    expect(minutesFor(180)).toBe(120);
    expect(minutesFor(40)).toBe(27);
  });
});
