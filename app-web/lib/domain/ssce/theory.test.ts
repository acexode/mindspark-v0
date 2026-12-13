import { describe, expect, it } from "vitest";
import { addAttempt, cleanAwarded, MAX_THEORY_ATTEMPTS, minutesPerTheoryQuestion, nextTheoryQuestion, summariseTheory, theoryScore } from "./theory";
import type { TheoryAttempt } from "./types";

const attempt = (questionId: string, awarded: number[], points = 5, subjectId = "sec.physics"): TheoryAttempt => ({
  questionId,
  subjectId,
  at: "2026-12-13T10:00:00.000Z",
  awarded,
  points,
  method: "self",
  answer: "x".repeat(30),
});

describe("theory marking", () => {
  it("keeps only real, distinct guide points", () => {
    expect(cleanAwarded([4, 0, 0, 9, -1, 1.5, 2], 5)).toEqual([0, 2, 4]);
  });

  it("scores one mark per point and passes at 60%", () => {
    expect(theoryScore({ awarded: [0, 1, 2], points: 5 })).toEqual({ marks: 3, outOf: 5, percent: 60, passed: true });
    expect(theoryScore({ awarded: [0], points: 5 }).passed).toBe(false);
    expect(theoryScore({ awarded: [], points: 0 }).percent).toBe(0);
  });

  it("shares the paper's time across the questions a candidate answers", () => {
    expect(minutesPerTheoryQuestion(150, [{ answer: 5 }, { answer: 5 }])).toBe(15);
    expect(minutesPerTheoryQuestion(120, [{ answer: 1 }, { answer: 1 }, { answer: 1 }])).toBe(40);
  });

  it("judges each question on its latest attempt, per subject", () => {
    const list = [attempt("q1", [0, 1, 2, 3, 4]), attempt("q1", []), attempt("q2", [0]), attempt("m1", [0], 5, "sec.mathematics")];
    const s = summariseTheory(list, "sec.physics");
    expect(s.attempted).toBe(2);
    expect(s.average).toBe(60); // q1 100% (latest), q2 20%
  });

  it("offers fresh questions first, then the weakest", () => {
    const s = summariseTheory([attempt("q1", [0, 1, 2]), attempt("q2", [0])], "sec.physics");
    expect(nextTheoryQuestion(["q1", "q2", "q3"], s)).toBe("q3");
    expect(nextTheoryQuestion(["q1", "q2"], s)).toBe("q2");
    expect(nextTheoryQuestion(["q1", "q2"], s, "q2")).toBe("q1");
    expect(nextTheoryQuestion([], s)).toBeNull();
  });

  it("caps the stored attempts", () => {
    let list: TheoryAttempt[] = [];
    for (let i = 0; i < MAX_THEORY_ATTEMPTS + 5; i++) list = addAttempt(list, attempt(`q${i}`, []));
    expect(list).toHaveLength(MAX_THEORY_ATTEMPTS);
    expect(list[0].questionId).toBe(`q${MAX_THEORY_ATTEMPTS + 4}`);
  });
});
