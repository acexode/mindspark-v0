import { describe, expect, it } from "vitest";
import type { Question } from "@/lib/content/schema";
import { answerValues, matchOption } from "./answers";
import { problemFromQuestion, problemFromStatement, toPublicProblem } from "./problems";

const SUB = "sec.mathematics.algebra.quadratic-equations";
const base = { subtopicId: SUB, objectiveIds: [`${SUB}.o1`], difficulty: 2, explanation: "Because of the working shown.", misconceptionTags: [], examMeta: { board: "WAEC", style: "exam-pattern" }, provenance: {} };
const mcq = (id: string, stem: string, options: string[], correct = "a"): Question =>
  ({ ...base, id: `${SUB}.${id}`, type: "mcq", stem, options: options.map((text, i) => ({ id: "abcd"[i]!, text })), correctOptionId: correct }) as unknown as Question;
const numeric = (id: string, stem: string, value: number | string): Question =>
  ({ ...base, id: `${SUB}.${id}`, type: "numeric", stem, correctValue: value }) as unknown as Question;

describe("answer keys read as numbers", () => {
  it.each([
    ["$x = 2$ or $x = 3$", [2, 3]],
    ["x = -2, x = 5", [-2, 5]],
    ["−1, 0, 1", [-1, 0, 1]],
    ["$\\frac{1}{4}$", [0.25]],
    ["−3/2", [-1.5]],
    ["2 and 3", [2, 3]],
    ["{2, 3}", [2, 3]],
    ["1 ± √(3)/3", [1 + Math.sqrt(3) / 3, 1 - Math.sqrt(3) / 3]],
    ["₦9,000", null],
    ["5 hours", null],
    ["$2x^2 - 5x - 3 = 0$", null],
    ["No real roots", null],
  ] as const)("%s", (text, expected) => {
    const values = answerValues(text, "x");
    if (expected === null) expect(values).toBeNull();
    else expect(values?.map((v) => Math.round(v * 1e6) / 1e6)).toEqual(expected.map((v) => Math.round(v * 1e6) / 1e6));
  });
});

describe("which bank questions the workspace takes", () => {
  it("takes an equation in one unknown whose solutions are the key", () => {
    const problem = problemFromQuestion(mcq("q001", "Solve $x^2 - 5x + 6 = 0$.", ["$x = 2$ or $x = 3$", "$x = -2$ or $x = -3$", "$x = 1$ or $x = 6$"]));
    expect(problem).toMatchObject({ kind: "solve", start: "x^2 - 5x + 6 = 0", variable: "x", answer: [2, 3], ref: `q:${SUB}.q001` });
  });

  it("takes a numeric question in another letter", () => {
    expect(problemFromQuestion(numeric("q002", "Solve for $m$: $5m - 3 = 22$", 5))).toMatchObject({ kind: "solve", variable: "m" });
  });

  it("takes an evaluate question whose value is the key", () => {
    expect(problemFromQuestion(numeric("q003", "Evaluate $16^{\\frac{3}{4}}$.", 8))).toMatchObject({ kind: "evaluate", answer: [8] });
  });

  it("takes plain-text maths from older papers", () => {
    const problem = problemFromQuestion(mcq("q004", "Solve the equation (x − 2)(x − 3) = 12", ["−1, 6", "1, −6", "2, 3"]));
    expect(problem).toMatchObject({ kind: "solve", start: "(x - 2)(x - 3) = 12" });
  });

  it.each([
    ["a key that disagrees with the equation", mcq("q010", "Solve $x^2 - 5x + 6 = 0$.", ["$x = 1$ or $x = 6$", "$x = 2$ or $x = 3$", "x = 0"])],
    ["a key we cannot read", mcq("q011", "What is the nature of the roots of $3x^2 - 4x + 2 = 0$?", ["No real roots", "Two equal roots", "Two real roots"])],
    ["an equation with two letters", mcq("q012", "If $x^2 + kx + 9 = 0$ has equal roots, find $k$.", ["6", "3", "9"])],
    ["two pieces of maths", mcq("q013", "If $\\alpha$ and $\\beta$ are the roots of $2x^2 - 7x + 6 = 0$, find $\\alpha + \\beta$.", ["$\\frac{7}{2}$", "3", "6"])],
    ["a question that is already an answer", numeric("q014", "If $x = 3$, find $x$.", 3)],
    ["a theory question", { ...numeric("q015", "Solve $2x = 4$.", 2), type: "theory", markingGuide: ["a", "b", "c"] } as unknown as Question],
    ["a question with a figure", { ...numeric("q016", "Solve $2x = 4$.", 2), media: { kind: "image", src: "a.png", alt: "figure" } } as unknown as Question],
    ["a question about something else", numeric("q017", "A trader buys a radio for ₦5,000 and sells it for ₦6,000. Find the profit.", 1000)],
  ])("leaves out %s", (_label, question) => {
    expect(problemFromQuestion(question)).toBeNull();
  });

  it("keeps the answer on the server", () => {
    const problem = problemFromQuestion(numeric("q020", "Solve for $x$: $2x + 3 = 11$", 4))!;
    const shown = toPublicProblem(problem);
    expect(shown).not.toHaveProperty("answer");
    expect(JSON.stringify(shown)).not.toMatch(/"answer"/);
  });
});

describe("a problem handed over with its final answer (worked examples)", () => {
  it("builds a problem when the answer follows from the maths", () => {
    const problem = problemFromStatement({ id: "we-01", statement: "Solve $x^2 - 5x + 6 = 0$.", finalAnswer: "x = 2 \\text{ or } x = 3" });
    expect(problem).toMatchObject({ ref: "ex:we-01", kind: "solve", answer: [2, 3] });
    expect(problem?.questionId).toBeUndefined();
  });

  it("accepts the start separately and an evaluate answer", () => {
    expect(problemFromStatement({ id: "we-02", statement: "Work it out.", start: "16^{\\frac34}", finalAnswer: "8" })).toMatchObject({ kind: "evaluate" });
  });

  it("refuses an answer that does not follow", () => {
    expect(problemFromStatement({ id: "we-03", statement: "Solve $2x = 4$.", finalAnswer: "x = 3" })).toBeNull();
  });
});

describe("matching a final line to an option", () => {
  const options = [
    { id: "a", text: "$x = 2$ or $x = 3$" },
    { id: "b", text: "$x = -2$ or $x = -3$" },
    { id: "c", text: "$x = 2$ or $x = 3$" },
  ];
  it("prefers the correct option, then a wrong one with the same values, then none", () => {
    expect(matchOption(options, "c", [3, 2], "x")).toBe("c");
    expect(matchOption(options, "c", [-3, -2], "x")).toBe("b");
    expect(matchOption(options, "c", [1], "x")).toBeUndefined();
  });
});
