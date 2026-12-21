import { describe, expect, it } from "vitest";
import { answerFromLine } from "./grade";
import { MAX_LINES, cleanCount, parseLines, parseRef } from "./input";

const solve = { kind: "solve" as const, variable: "x" };
const evaluate = { kind: "evaluate" as const };
const options = [
  { id: "a", text: "$x = -2$ or $x = -3$" },
  { id: "b", text: "$x = 2$ or $x = 3$" },
  { id: "c", text: "$x = 1$ or $x = 6$" },
  { id: "d", text: "$x = -1$ or $x = 6$" },
];

describe("the final line becomes the answer practice would grade", () => {
  it("picks the option the roots amount to, in any order", () => {
    const mcq = { type: "mcq" as const, options, correctOptionId: "b" };
    expect(answerFromLine(solve, mcq, "x=3\\text{ or }x=2")).toEqual({ optionId: "b" });
    expect(answerFromLine(solve, mcq, "x=-2\\text{ or }x=-3")).toEqual({ optionId: "a" });
  });

  it("gives a value for a numeric question", () => {
    expect(answerFromLine(solve, { type: "numeric" as const }, "x=\\frac{7}{2}")).toEqual({ value: 3.5 });
    expect(answerFromLine(evaluate, { type: "numeric" as const }, "\\frac{17}{12}")).toEqual({ value: 1.416666667 });
  });

  it("reads nothing it cannot", () => {
    expect(answerFromLine(solve, { type: "numeric" as const }, "x=2\\text{ or }x=3")).toBeNull();
    expect(answerFromLine(solve, { type: "numeric" as const }, "x>2")).toBeNull();
    expect(answerFromLine(evaluate, { type: "theory" as const }, "4")).toBeNull();
  });
});

describe("input from the browser", () => {
  it("accepts only short lists of short strings", () => {
    expect(parseLines(["2x=8", "x=4"])).toEqual(["2x=8", "x=4"]);
    expect(parseLines("2x=8")).toBeNull();
    expect(parseLines([1])).toBeNull();
    expect(parseLines(Array(MAX_LINES + 1).fill("x"))).toBeNull();
    expect(parseLines(["x".repeat(301)])).toBeNull();
  });

  it("accepts question and worked-example references only", () => {
    expect(parseRef("q:sec.mathematics.algebra.linear-equations.q001")).toBe("q:sec.mathematics.algebra.linear-equations.q001");
    expect(parseRef("ex:sec.mathematics.algebra.linear-equations.ex1")).not.toBeNull();
    expect(parseRef("../etc/passwd")).toBeNull();
    expect(parseRef(42)).toBeNull();
  });

  it("cleans counts", () => {
    expect([cleanCount(3.7), cleanCount(-1), cleanCount(999), cleanCount("2"), cleanCount(NaN)]).toEqual([3, 0, 50, 0, 0]);
  });
});
