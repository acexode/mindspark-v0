import { describe, expect, it } from "vitest";
import { closingLine, phaseOf, START, summarise, walkReducer, type PredictOutcome, type PublicStepKind, type WalkState } from "./walkthrough";

const KINDS: PublicStepKind[] = ["shown", "shown", "predict", "shown", "predict"];
const reduce = walkReducer(KINDS);

const outcome = (correct: boolean): PredictOutcome => ({ picked: correct ? "a" : "b", correct, correctOptionId: "a", math: "3x = 12", why: "Add 3." });

function run(...actions: Parameters<typeof reduce>[1][]): WalkState {
  return actions.reduce(reduce, START);
}

describe("walkthrough state", () => {
  it("starts with only the problem on screen and the first step one press away", () => {
    expect(START.shown).toBe(0);
    expect(phaseOf(START, KINDS)).toEqual({ kind: "reveal", step: 0 });
  });

  it("shows plain steps one press at a time", () => {
    const state = run({ type: "reveal" }, { type: "reveal" });
    expect(state.shown).toBe(2);
    expect(phaseOf(state, KINDS)).toEqual({ kind: "predict", step: 2 });
  });

  it("will not reveal a predict step by pressing: the pick comes first", () => {
    const atPredict = run({ type: "reveal" }, { type: "reveal" });
    expect(reduce(atPredict, { type: "reveal" })).toBe(atPredict);
  });

  it("reveals the predict step with the verdict, right or wrong", () => {
    const atPredict = run({ type: "reveal" }, { type: "reveal" });
    for (const correct of [true, false]) {
      const after = reduce(atPredict, { type: "predicted", step: 2, outcome: outcome(correct) });
      expect(after.shown).toBe(3);
      expect(after.outcomes[2].correct).toBe(correct);
      expect(phaseOf(after, KINDS)).toEqual({ kind: "reveal", step: 3 });
    }
  });

  it("ignores a verdict for any step other than the one being asked", () => {
    const atPredict = run({ type: "reveal" }, { type: "reveal" });
    expect(reduce(atPredict, { type: "predicted", step: 4, outcome: outcome(true) })).toBe(atPredict);
    const early = run({ type: "reveal" });
    expect(reduce(early, { type: "predicted", step: 2, outcome: outcome(true) })).toBe(early);
  });

  it("ignores a second verdict for a step already answered", () => {
    const answered = run({ type: "reveal" }, { type: "reveal" }, { type: "predicted", step: 2, outcome: outcome(false) });
    expect(reduce(answered, { type: "predicted", step: 2, outcome: outcome(true) })).toBe(answered);
  });

  it("finishes when the last step is on screen, and goes no further", () => {
    const done = run(
      { type: "reveal" },
      { type: "reveal" },
      { type: "predicted", step: 2, outcome: outcome(true) },
      { type: "reveal" },
      { type: "predicted", step: 4, outcome: outcome(false) },
    );
    expect(phaseOf(done, KINDS)).toEqual({ kind: "done" });
    expect(reduce(done, { type: "reveal" })).toBe(done);
    expect(summarise(done, KINDS)).toEqual({ steps: 5, predicts: 2, right: 1, finished: true });
  });

  it("starts again from the problem", () => {
    const some = run({ type: "reveal" }, { type: "reveal" }, { type: "predicted", step: 2, outcome: outcome(true) });
    expect(reduce(some, { type: "restart" })).toEqual(START);
  });
});

describe("closingLine", () => {
  it.each([
    [{ steps: 4, predicts: 1, right: 1, finished: true }, "You predicted the key step yourself."],
    [{ steps: 5, predicts: 2, right: 2, finished: true }, "You predicted both key steps yourself."],
    [{ steps: 5, predicts: 2, right: 1, finished: true }, "You predicted 1 of 2 key steps yourself. Have another look at the one that caught you."],
    [{ steps: 5, predicts: 2, right: 0, finished: true }, "The key steps are worth another look. Go through it again when you are ready; it gets quicker."],
  ])("%o", (summary, line) => {
    expect(closingLine(summary)).toBe(line);
  });
});
