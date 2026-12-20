import { describe, expect, it } from "vitest";
import { ASK_ONE_IN, confidenceFeedback, parseConfidence, shouldAskConfidence, type ConfidenceSurface } from "./confidence";

const ids = Array.from({ length: 2000 }, (_, i) => `sec.mathematics.algebra.linear-equations.q${String(i).padStart(4, "0")}`);
const ask = (questionId: string, surface: ConfidenceSurface, seed = "2026-12-20", enabled = true) =>
  shouldAskConfidence({ questionId, surface, enabled }, seed);

describe("shouldAskConfidence", () => {
  it("gives the same answer every time for the same question and day (a reload changes nothing)", () => {
    const first = ids.map((id) => ask(id, "practice"));
    const second = ids.map((id) => ask(id, "practice"));
    expect(second).toEqual(first);
  });

  it("asks about one question in five in practice, quizzes and lesson checks", () => {
    for (const surface of ["practice", "quiz", "lesson"] as const) {
      const rate = ids.filter((id) => ask(id, surface)).length / ids.length;
      expect(rate).toBeGreaterThan(1 / ASK_ONE_IN - 0.03);
      expect(rate).toBeLessThan(1 / ASK_ONE_IN + 0.03);
    }
  });

  it("asks a different set of questions on a different day", () => {
    const today = ids.filter((id) => ask(id, "practice", "2026-12-20"));
    const tomorrow = ids.filter((id) => ask(id, "practice", "2026-12-21"));
    expect(tomorrow).not.toEqual(today);
  });

  it("asks every notebook question", () => {
    expect(ids.every((id) => ask(id, "notebook"))).toBe(true);
  });

  it("never asks inside a timed mock or the daily timed set", () => {
    expect(ids.some((id) => ask(id, "mock") || ask(id, "timed-set"))).toBe(false);
  });

  it("never asks when the student has turned it off", () => {
    expect(ids.some((id) => ask(id, "practice", "2026-12-20", false) || ask(id, "notebook", "2026-12-20", false))).toBe(false);
  });
});

describe("parseConfidence", () => {
  it.each([1, 2, 3])("accepts %i", (value) => expect(parseConfidence(value)).toEqual({ ok: true, value }));
  it("treats a missing rating as not asked", () => {
    expect(parseConfidence(undefined)).toEqual({ ok: true, value: undefined });
    expect(parseConfidence(null)).toEqual({ ok: true, value: undefined });
  });
  it.each([0, 4, -1, 2.5, "3", NaN, true, {}])("rejects %s", (value) => expect(parseConfidence(value)).toEqual({ ok: false }));
});

describe("confidenceFeedback", () => {
  it("speaks up for a right guess and a confident miss only", () => {
    expect(confidenceFeedback(true, 1)?.text).toBe("Right, but you were guessing. It will come back in a few days to make sure.");
    expect(confidenceFeedback(false, 3)?.text).toBe("You were very sure, but this one is wrong. That is worth a closer look.");
    for (const [correct, level] of [[true, 2], [true, 3], [false, 1], [false, 2], [true, undefined], [false, undefined]] as const) {
      expect(confidenceFeedback(correct, level)).toBeNull();
    }
  });
});
