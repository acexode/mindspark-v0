import { describe, expect, it } from "vitest";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { calibration, calibrationSentence, MIN_RATED_ANSWERS } from "./calibration";

function answers(conf: 1 | 2 | 3 | undefined, right: number, wrong: number): EvidenceEvent[] {
  const one = (ok: boolean, i: number): EvidenceEvent => ({
    k: "answer",
    at: "2026-12-20T10:00:00.000Z",
    q: `sec.mathematics.algebra.linear-equations.q${i}`,
    sub: "sec.mathematics.algebra.linear-equations",
    ok,
    src: "practice",
    ...(conf ? { conf } : {}),
  });
  return [...Array.from({ length: right }, (_, i) => one(true, i)), ...Array.from({ length: wrong }, (_, i) => one(false, i))];
}

describe("calibration", () => {
  it("is null below 30 rated answers, however many unrated ones there are", () => {
    expect(calibration([...answers(3, 20, 9), ...answers(undefined, 200, 50)])).toBeNull();
    expect(MIN_RATED_ANSWERS).toBe(30);
  });

  it("reports accuracy and counts per level from 30 rated answers", () => {
    const result = calibration([...answers(3, 21, 4), ...answers(1, 2, 3), { k: "lesson", at: "2026-12-20T09:00:00.000Z", sub: "x.y" }]);
    expect(result?.rated).toBe(30);
    expect(result?.levels).toEqual([
      { level: 1, label: "Guessing", count: 5, correct: 2, accuracy: 40 },
      { level: 2, label: "Fairly sure", count: 0, correct: 0, accuracy: null },
      { level: 3, label: "Very sure", count: 25, correct: 21, accuracy: 84 },
    ]);
  });
});

describe("calibrationSentence", () => {
  it("talks about very sure first", () => {
    const result = calibration([...answers(3, 21, 4), ...answers(1, 2, 3)]);
    expect(calibrationSentence(result)).toBe("When you say you're very sure, you're right 84% of the time.");
  });

  it("falls back to the next level with at least ten answers", () => {
    const result = calibration([...answers(3, 5, 0), ...answers(2, 14, 6), ...answers(1, 3, 2)]);
    expect(calibrationSentence(result)).toBe("When you say you're fairly sure, you're right 70% of the time.");
  });

  it("names the student, without pronouns, for a parent", () => {
    const result = calibration(answers(3, 27, 3));
    expect(calibrationSentence(result, "Ada")).toBe("When Ada is very sure of an answer, the answer is right 90% of the time.");
  });

  it("says nothing below the threshold", () => {
    expect(calibrationSentence(null)).toBeNull();
  });
});
