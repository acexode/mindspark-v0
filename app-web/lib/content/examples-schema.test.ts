import { describe, expect, it } from "vitest";
import { getContentIndex } from "./loader";
import { toPublicExample, workedExampleFileSchema, workedExampleSchema, type WorkedExample } from "./examples-schema";

const SUB = "sec.mathematics.algebra.linear-equations";

function example(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: `${SUB}.we01`,
    title: "Unknowns on both sides",
    difficulty: "core",
    problem: "Solve $5x - 3 = 2x + 9$.",
    steps: [
      { math: "5x - 2x - 3 = 9", why: "Subtract $2x$ from both sides." },
      { math: "3x - 3 = 9", why: "Collect like terms." },
      {
        math: "3x = 12",
        why: "Add 3 to both sides.",
        predict: {
          prompt: "What should the next line be?",
          options: [
            { id: "a", math: "3x = 12" },
            { id: "b", math: "3x = 6" },
            { id: "c", math: "x = 9 - 3" },
            { id: "d", math: "3x = -12" },
          ],
          correctOptionId: "a",
          optionMisconceptions: { b: "sec.mathematics.mc.sign-not-changed-when-moving-terms" },
        },
      },
      { math: "x = 4", why: "Divide both sides by 3." },
    ],
    answer: "x = 4",
    check: "Substitute: $5(4) - 3 = 17$ and $2(4) + 9 = 17$.",
    misconceptionIds: [],
    ...overrides,
  };
}

type Raw = ReturnType<typeof example>;
const steps = (raw: Raw) => raw.steps as Array<Record<string, unknown> & { predict?: Record<string, unknown> }>;
const fails = (raw: Raw, message: RegExp) => {
  const result = workedExampleSchema.safeParse(raw);
  expect(result.success).toBe(false);
  if (!result.success) expect(result.error.issues.map((i) => i.message).join("; ")).toMatch(message);
};

describe("worked example schema", () => {
  it("accepts an example written to the contract", () => {
    expect(workedExampleSchema.safeParse(example()).success).toBe(true);
  });

  it("checks the id grammar", () => {
    fails(example({ id: `${SUB}.we1` }), /Invalid worked example id/);
    fails(example({ id: `${SUB}.example01` }), /Invalid worked example id/);
  });

  it("wants 3 to 8 steps", () => {
    const raw = example();
    fails({ ...raw, steps: steps(raw).slice(2), answer: "x = 4" }, /at least 3/);
  });

  it("never pauses on the first step", () => {
    const raw = example();
    const s = steps(raw);
    s[0] = { ...s[0], predict: { ...s[2].predict, options: (s[2].predict!.options as Array<{ id: string; math: string }>).map((o) => (o.id === "a" ? { ...o, math: s[0].math } : o)) } };
    fails(raw, /first step cannot be a predict step/);
  });

  it("needs one or two predict steps", () => {
    const raw = example();
    delete steps(raw)[2].predict;
    fails(raw, /Needs 1 or 2 predict steps, has 0/);
  });

  it("requires the correct option to be the step's own line, spaces aside", () => {
    const raw = example();
    steps(raw)[2].predict!.correctOptionId = "b";
    delete steps(raw)[2].predict!.optionMisconceptions;
    fails(raw, /correct option must equal the step's math/);
    const spaced = example();
    steps(spaced)[2].math = "3x=12";
    expect(workedExampleSchema.safeParse(spaced).success).toBe(true);
  });

  it("wants exactly four distinct options a to d", () => {
    const raw = example();
    const predict = steps(raw)[2].predict!;
    predict.options = (predict.options as unknown[]).slice(0, 3);
    fails(raw, /exactly 4|4 element/);
    const twin = example();
    const opts = steps(twin)[2].predict!.options as Array<{ id: string; math: string }>;
    opts[3] = { id: "d", math: "3x = 6" };
    fails(twin, /Two options read the same/);
  });

  it("keeps misconceptions off the correct option", () => {
    const raw = example();
    steps(raw)[2].predict!.optionMisconceptions = { a: "sec.mathematics.mc.sign-not-changed-when-moving-terms" };
    fails(raw, /correct option cannot carry a misconception/);
  });

  it("requires the answer to repeat the last step, in LaTeX without $", () => {
    fails(example({ answer: "x = 5" }), /answer must equal the last step/);
    fails(example({ answer: "$x = 4$" }), /without \$ delimiters/);
  });

  it("asks a file for two examples or more, at least one core, with ids under its subtopic", () => {
    const one = example();
    const two = example({ id: `${SUB}.we02`, difficulty: "stretch" });
    expect(workedExampleFileSchema.safeParse({ subtopicId: SUB, examples: [one, two] }).success).toBe(true);
    expect(workedExampleFileSchema.safeParse({ subtopicId: SUB, examples: [one] }).success).toBe(false);
    const stretchOnly = workedExampleFileSchema.safeParse({ subtopicId: SUB, examples: [{ ...one, difficulty: "stretch" }, two] });
    expect(stretchOnly.success).toBe(false);
    const dup = workedExampleFileSchema.safeParse({ subtopicId: SUB, examples: [one, { ...two, id: one.id }] });
    expect(dup.success).toBe(false);
    const foreign = workedExampleFileSchema.safeParse({ subtopicId: SUB, examples: [one, { ...two, id: "sec.mathematics.algebra.expressions.we02" }] });
    expect(foreign.success).toBe(false);
  });
});

describe("toPublicExample", () => {
  const parsed = workedExampleSchema.parse(example()) as WorkedExample;
  const shown = toPublicExample(parsed);

  it("strips the answer key and everything that would give it away", () => {
    const json = JSON.stringify(shown);
    for (const field of ["correctOptionId", "optionMisconceptions", "misconceptionIds", "answer", "check"]) {
      expect(json).not.toContain(`"${field}"`);
    }
  });

  it("hides a predict step's own line and reason until the server has checked the pick", () => {
    expect(shown.steps[2]).toEqual({
      kind: "predict",
      prompt: "What should the next line be?",
      options: [
        { id: "a", math: "3x = 12" },
        { id: "b", math: "3x = 6" },
        { id: "c", math: "x = 9 - 3" },
        { id: "d", math: "3x = -12" },
      ],
    });
    expect(shown.steps[0]).toEqual({ kind: "shown", math: "5x - 2x - 3 = 9", why: "Subtract $2x$ from both sides." });
    expect(shown.subtopicId).toBe(SUB);
  });

  it("leaks no answer key from any example in the content", () => {
    const all = [...getContentIndex().workedExampleById.values()];
    expect(all.length).toBeGreaterThanOrEqual(8);
    for (const ex of all) {
      const json = JSON.stringify(toPublicExample(ex));
      expect(json).not.toMatch(/correctOptionId|optionMisconceptions|"answer"|"check"|sec\.mathematics\.mc\./);
      ex.steps.forEach((step, i) => {
        if (step.predict) expect(toPublicExample(ex).steps[i]).not.toHaveProperty("math");
      });
    }
  });
});
