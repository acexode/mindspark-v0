import { describe, expect, it } from "vitest";
import { getContentIndex } from "./loader";
import { exampleIssues, validateWorkedExamples } from "./examples-validate";
import type { WorkedExample } from "./examples-schema";

const known = new Set(["sec.mathematics.mc.sign-not-changed-when-moving-terms"]);
const exists = (id: string) => known.has(id);

function example(patch: Partial<WorkedExample> = {}): WorkedExample {
  return {
    id: "sec.mathematics.algebra.linear-equations.we01",
    title: "Unknowns on both sides",
    difficulty: "core",
    problem: "Solve $5x - 3 = 2x + 9$.",
    steps: [
      { math: "5x - 2x - 3 = 9", why: "Subtract $2x$ from both sides." },
      {
        math: "3x = 12",
        why: "Collect terms and add 3.",
        predict: {
          prompt: "What comes next?",
          options: [
            { id: "a", math: "3x = 12" },
            { id: "b", math: "3x = 6" },
            { id: "c", math: "x = 6" },
            { id: "d", math: "3x = -12" },
          ],
          correctOptionId: "a",
          optionMisconceptions: { b: "sec.mathematics.mc.sign-not-changed-when-moving-terms" },
        },
      },
      { math: "x = 4", why: "Divide by 3." },
    ],
    answer: "x = 4",
    check: "Substitute: $5(4) - 3 = 17$.",
    misconceptionIds: [],
    ...patch,
  };
}

describe("worked example checks", () => {
  it("passes a clean example", () => {
    expect(exampleIssues(example(), exists)).toEqual([]);
  });

  it("finds maths that KaTeX cannot render, in lines, options, answer and prose", () => {
    const bad = example({ answer: "x = \\frac{4", problem: "Solve $\\frac{x}{$." });
    bad.steps[1].predict!.options[2] = { id: "c", math: "\\badcommand{x}" };
    const issues = exampleIssues(bad, exists);
    expect(issues.some((m) => m.startsWith("answer: maths does not render"))).toBe(true);
    expect(issues.some((m) => m.startsWith("problem: maths does not render"))).toBe(true);
    expect(issues.some((m) => m.startsWith("step 2 option c: maths does not render"))).toBe(true);
  });

  it("finds an unbalanced $ and LaTeX left outside maths markers", () => {
    const issues = exampleIssues(example({ check: "Substitute $x = 4 into it.", title: "Using \\frac{1}{2}" }), exists);
    expect(issues).toContain("check: unbalanced $ (every piece of maths needs an opening and a closing $)");
    expect(issues).toContain("title: LaTeX outside maths markers; wrap it in $…$ so it renders");
  });

  it("names misconception ids that are not in the catalogue", () => {
    const bad = example({ misconceptionIds: ["sec.mathematics.mc.no-such-thing"] });
    bad.steps[1].predict!.optionMisconceptions = { c: "sec.mathematics.mc.also-missing" };
    expect(exampleIssues(bad, exists)).toEqual([
      "step 2 option c: unknown misconception sec.mathematics.mc.also-missing",
      "misconceptionIds: unknown misconception sec.mathematics.mc.no-such-thing",
    ]);
  });

  it("finds nothing wrong with the examples in the content", () => {
    expect(validateWorkedExamples(getContentIndex())).toEqual([]);
  });
});
