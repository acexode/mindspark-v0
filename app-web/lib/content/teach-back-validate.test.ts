import { describe, expect, it } from "vitest";
import type { Lesson } from "./schema";
import { validateTeachBack } from "./teach-back-validate";

const lesson = (teachBack: Lesson["teachBack"]): Lesson => ({
  id: "sec.mathematics.algebra.linear-equations.lesson",
  subtopicId: "sec.mathematics.algebra.linear-equations",
  title: "Linear equations",
  estimatedMinutes: 10,
  objectiveIds: ["sec.mathematics.algebra.linear-equations.o1"],
  blocks: [{ type: "text", markdown: "Never divide first. A common slip is to change only one side." }],
  provenance: { sources: [{ id: "a", title: "Mindspark", type: "authored" }], reviewStatus: "draft", verified: false },
  teachBack,
});

const points = [
  { id: "kp1", text: "Do the same to both sides", accept: ["both sides"] },
  { id: "kp2", text: "Use inverse operations", accept: ["inverse"] },
  { id: "kp3", text: "Check by substituting", accept: ["substitute"] },
];

describe("validateTeachBack", () => {
  it("passes lessons without teachBack and well-formed ones", () => {
    expect(validateTeachBack([lesson(undefined)])).toEqual([]);
    expect(validateTeachBack([lesson({ prompt: "Explain how to solve an equation.", keyPoints: points, commonErrors: [] })])).toEqual([]);
  });

  it("flags a phrase shared by two key points and a phrase with nothing to match", () => {
    const issues = validateTeachBack([
      lesson({ prompt: "Explain how to solve an equation.", keyPoints: [points[0]!, { ...points[1]!, accept: ["Both  sides", "?!"] }, points[2]!], commonErrors: [] }),
    ]);
    expect(issues.map((i) => i.severity)).toEqual(["error", "error"]);
    expect(issues[0]!.message).toContain("both kp1 and kp2");
  });

  it("warns when a common error appears affirmed in the lesson's own text, not when negated", () => {
    const errors = (detect: string[]) => [{ text: "Change one side only", detect, correction: "Change both sides equally." }];
    expect(validateTeachBack([lesson({ prompt: "Explain how to solve an equation.", keyPoints: points, commonErrors: errors(["divide first"]) })])).toEqual([]);
    const issues = validateTeachBack([lesson({ prompt: "Explain how to solve an equation.", keyPoints: points, commonErrors: errors(["only one side"]) })]);
    expect(issues).toHaveLength(1);
    expect(issues[0]!.severity).toBe("warning");
  });
});
