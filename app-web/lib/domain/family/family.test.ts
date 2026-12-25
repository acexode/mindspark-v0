import { describe, expect, it } from "vitest";
import { passwordError } from "@/lib/domain/auth/validation";
import type { ReportData } from "@/lib/domain/report/types";
import { newOneTimePassword } from "./one-time-password";
import { reportForParent } from "./report";
import { mayRemoveParent, parentSight, readShares, seesNothing } from "./sight";
import { subjectWords } from "./subjects";
import { nameSome } from "./words";

const NONE = { studyDays: false, results: false, report: false };

describe("what a parent may see", () => {
  it("a child at school, whatever their shares say", () => {
    expect(parentSight("secondary", null)).toEqual({ studyDays: true, results: true, report: true, classTests: true, school: true, care: true });
    expect(parentSight("secondary", NONE)).toMatchObject({ report: true, care: true });
  });
  it("a university student: each thing alone, never class tests or care", () => {
    expect(seesNothing(parentSight("undergraduate", null))).toBe(true);
    for (const studyDays of [true, false])
      for (const results of [true, false])
        for (const report of [true, false]) expect(parentSight("undergraduate", { studyDays, results, report })).toEqual({ studyDays, results, report, classTests: false, school: false, care: false });
  });
  it("reads a choice from a browser strictly", () => {
    expect(readShares({ studyDays: "true", results: 1, report: true, care: true })).toEqual({ studyDays: false, results: false, report: true });
    for (const odd of [null, undefined, "x", [true]]) expect(readShares(odd)).toEqual(NONE);
  });
  it("only a university student removes a parent alone", () => {
    expect([mayRemoveParent("secondary"), mayRemoveParent("undergraduate")]).toEqual([false, true]);
  });
});

describe("the report a parent gets", () => {
  const data = {
    studentName: "Ada", classLabel: "Year 2", levelLabel: "University", undergraduate: true, today: "2026-12-16", subjects: [], overall: 60, startedCount: 1, answeredTotal: 40,
    streak: 3, studyHours: 12, activity: { activeDays: 5 }, focus: [], mistakesOpen: 2, utme: null, ssce: null, schoolResults: "CGPA 4.10", vivas: "2 vivas", surprise: "new",
  } as unknown as ReportData;
  it("leaves out study days and results unless those are shared too, and interviews always", () => {
    const only = reportForParent(data, parentSight("undergraduate", { ...NONE, report: true }))!;
    expect(only).toMatchObject({ overall: 60, streak: null, studyHours: null, activity: null, schoolResults: null });
    const all = reportForParent(data, parentSight("undergraduate", { studyDays: true, results: true, report: true }))!;
    expect(all).toMatchObject({ streak: 3, studyHours: 12, schoolResults: "CGPA 4.10" });
    for (const r of [only, all]) expect(Object.keys(r)).not.toEqual(expect.arrayContaining(["vivas"]));
    expect(JSON.stringify(all)).not.toMatch(/surprise|vivas/);
    expect(reportForParent(data, parentSight("undergraduate", NONE))).toBeNull();
  });
});

describe("a subject in words", () => {
  const lesson = (name: string, score: number, answers = 5) => ({ name, score, answers });
  const words = (...lessons: ReturnType<typeof lesson>[]) => subjectWords({ id: "m", name: "Mathematics", total: 38, lessons });
  it("puts how it is going before how much is left", () => {
    expect(words(lesson("Surds", 90), lesson("Fractions", 30), lesson("Sets", 95))).toMatchObject({ word: "Going well", tone: "good", covered: "3 of 38 lessons practised", strongest: "Sets", needsPractice: "Fractions" });
    expect(words(lesson("Sets", 95))).toMatchObject({ word: "Very strong", needsPractice: null });
    expect(words(lesson("Sets", 20))).toMatchObject({ word: "Needs more practice", needsPractice: "Sets", strongest: null });
  });
  it("does not judge from two answers", () => {
    expect(words(lesson("Sets", 0, 2))).toMatchObject({ word: "Just started", needsPractice: null });
    expect(words()).toBeNull();
  });
});

it("lists names as a person would", () => {
  expect([nameSome(["A"]), nameSome(["A", "B"]), nameSome(["A", "B", "C", "D"]), nameSome(["A", "B", "C"], 3)]).toEqual(["A", "A and B", "A, B and 2 more lessons", "A, B and C"]);
});

it("makes one-time passwords that pass our own rules and read aloud", () => {
  let i = 0;
  for (let n = 0; n < 200; n++) {
    const password = newOneTimePassword((max) => (i = (i * 31 + 17) % 9973) % max);
    expect(password).toMatch(/^[a-z]+-[a-z]+-[a-z]+-\d{3}$/);
    expect(passwordError(password, "ada")).toBeUndefined();
  }
});
