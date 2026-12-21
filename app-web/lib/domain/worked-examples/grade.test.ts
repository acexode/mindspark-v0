import { describe, expect, it } from "vitest";
import type { WorkedExample } from "@/lib/content/examples-schema";
import { gradePrediction } from "./grade";

const MC = "sec.mathematics.mc.sign-not-changed-when-moving-terms";
const EXAMPLE: WorkedExample = {
  id: "sec.mathematics.algebra.linear-equations.we01",
  title: "Unknowns on both sides",
  difficulty: "core",
  problem: "Solve $5x - 3 = 2x + 9$.",
  steps: [
    { math: "3x - 3 = 9", why: "Subtract $2x$." },
    {
      math: "3x = 12",
      why: "Add 3 to both sides.",
      predict: {
        prompt: "What comes next?",
        options: [
          { id: "a", math: "3x = 6" },
          { id: "b", math: "3x = 12" },
          { id: "c", math: "x = 12" },
          { id: "d", math: "3x = -12" },
        ],
        correctOptionId: "b",
        optionMisconceptions: { a: MC },
      },
    },
    { math: "x = 4", why: "Divide by 3." },
  ],
  answer: "x = 4",
  check: "Substitute.",
  misconceptionIds: [],
};

describe("gradePrediction", () => {
  it("marks the right pick right, with the step's line and reason and no misconception", () => {
    expect(gradePrediction(EXAMPLE, 1, "b")).toEqual({ ok: true, correct: true, picked: "b", correctOptionId: "b", math: "3x = 12", why: "Add 3 to both sides.", misconceptionId: null });
  });

  it("names the misconception behind a mapped wrong pick", () => {
    expect(gradePrediction(EXAMPLE, 1, "a")).toMatchObject({ ok: true, correct: false, correctOptionId: "b", misconceptionId: MC });
  });

  it("gives no misconception for an unmapped wrong pick", () => {
    expect(gradePrediction(EXAMPLE, 1, "d")).toMatchObject({ ok: true, correct: false, misconceptionId: null });
  });

  it("refuses steps that are not predict steps, steps that do not exist, and options that are not offered", () => {
    expect(gradePrediction(EXAMPLE, 0, "a")).toEqual({ ok: false, reason: "not-a-predict-step" });
    expect(gradePrediction(EXAMPLE, 7, "a")).toEqual({ ok: false, reason: "no-such-step" });
    expect(gradePrediction(EXAMPLE, 1.5, "a")).toEqual({ ok: false, reason: "no-such-step" });
    expect(gradePrediction(EXAMPLE, -1, "a")).toEqual({ ok: false, reason: "no-such-step" });
    expect(gradePrediction(EXAMPLE, 1, "e")).toEqual({ ok: false, reason: "no-such-option" });
  });
});
