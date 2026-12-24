import { describe, expect, it } from "vitest";
import { checkWork, type CheckableProblem } from "./check";

/**
 * The equivalence table: each row is a line before, a line after, and whether the step is sound. "Sound" means the
 * same real solutions (solve) or the same value (evaluate), which is all the workspace promises to check.
 */
const solve = (start: string, variable = "x"): CheckableProblem => ({ kind: "solve", start, variable });
const step = (start: string, next: string, variable = "x") => checkWork(solve(start, variable), [next]).lines[0]!;

describe("equivalent equation steps are accepted", () => {
  it.each([
    ["2x+3=7", "2x=4"],
    ["2x+3=7", "2x=7-3"],
    ["2x=4", "x=2"],
    ["2x=4", "x=\\frac{4}{2}"],
    ["3x-5=x+7", "3x-x=7+5"],
    ["3x-5=x+7", "2x=12"],
    ["\\frac{x}{3}=4", "x=12"],
    ["\\frac{2x+1}{3}=5", "2x+1=15"],
    ["5-2x=11", "-2x=6"],
    ["5-2x=11", "x=-3"],
    ["2(x+1)=10", "2x+2=10"],
    ["-3(x-2)=9", "-3x+6=9"],
    ["4x=3", "x=\\frac34"],
    ["4x=3", "x=0.75"],
    ["x^2-5x+6=0", "(x-2)(x-3)=0"],
    ["(x-2)(x-3)=0", "x-2=0\\text{ or }x-3=0"],
    ["(x-2)(x-3)=0", "x=2\\text{ or }x=3"],
    ["(x-2)(x-3)=0", "x=2,x=3"],
    ["(x-2)(x-3)=0", "x=3\\ \\text{or}\\ x=2"],
    ["x^2=9", "x=\\pm3"],
    ["x^2=9", "x=3\\text{ or }x=-3"],
    ["x^2-5x+6=0", "x=\\frac{5\\pm\\sqrt{25-24}}{2}"],
    ["x^2-2x-1=0", "x=1\\pm\\sqrt2"],
    ["x^2=3x", "x^2-3x=0"],
    ["x^2-3x=0", "x(x-3)=0"],
    ["(x-1)^2=0", "x=1"],
    ["\\frac{1}{x}=2", "1=2x"],
    ["\\frac{3}{x-1}=\\frac{2}{x}", "3x=2(x-1)"],
    ["2^x=8", "2^x=2^3"],
    ["2^x=2^3", "x=3"],
    ["7=2x+1", "2x+1=7"],
    ["x^2+1=0", "x^2=-1"],
  ])("%s → %s", (start, next) => {
    expect(step(start, next).status).toBe("ok");
  });

  it("works in a letter other than x", () => {
    expect(step("3y-4=11", "3y=15", "y").status).toBe("ok");
    expect(step("3y-4=11", "y=5", "y").status).toBe("ok");
  });
});

describe("unsound steps are caught and named", () => {
  it.each([
    // a sign slip when moving a term
    ["2x+3=7", "2x=7+3", "sign-moved"],
    ["3x-5=x+7", "3x+x=7+5", "sign-moved"],
    ["5x-2=3x+6", "5x+3x=6+2", "sign-moved"],
    // a dropped term
    ["2x+3=x+7", "2x+3=7", "dropped-term"],
    ["3x+2=x+8", "3x-x=8", "dropped-term"],
    // doing something to one side only
    ["2x+3=7", "2x+3=10", "one-side-only"],
    ["x+1=5", "2x+2=5", "one-side-only"],
    // the wrong inverse operation
    ["2x=6", "x=4", "wrong-inverse"],
    ["x+3=7", "x=\\frac{7}{3}", "wrong-inverse"],
    ["\\frac{x}{2}=6", "x=3", "wrong-inverse"],
    ["x\\div 4=3", "x=-1", "wrong-inverse"],
    // cancelling across a fraction
    ["\\frac{x+6}{3}=4", "x+2=4", "fraction-cancel"],
    ["\\frac{2x+4}{2}=7", "2x+2=7", "fraction-cancel"],
    // log of a sum
    ["\\log(x+3)=1", "\\log x+\\log3=1", "log-of-sum"],
    ["\\log x+\\log 4=2", "\\log(x+4)=2", "log-of-sum"],
    // a bracket multiplied out with the minus on the first term only
    ["-3(x-2)=9", "-3x-6=9", "bracket-sign"],
    ["10-(x+2)=5", "10-x+2=5", "bracket-sign"],
    // (a+b)² = a² + b²
    ["(x+3)^2=25", "x^2+9=25", "square-of-sum"],
    // dividing by the unknown
    ["x^2=3x", "x=3", "divided-by-variable"],
    ["x(x-2)=5(x-2)", "x=5", "divided-by-variable"],
    // ± roots
    ["x^2=9", "x=3", "lost-negative-root"],
    ["(x-1)^2=16", "x-1=4", "lost-negative-root"],
    // a root lost some other way
    ["(x-2)(x-3)=0", "x=2", "lost-solution"],
    // a number off
    ["4x+2=3x+9", "x=8", "arithmetic"],
  ])("%s → %s is %s", (start, next, kind) => {
    const result = step(start, next);
    expect(result.status).toBe("wrong");
    expect(result.slip?.kind).toBe(kind);
    expect(result.message).toMatch(/^Line 1 doesn't follow from the question\./);
  });

  it("names the moved term in the message", () => {
    expect(step("3x-5=x+7", "3x+x=7+5").message).toContain("x");
    expect(step("2x+3=7", "2x=7+3").message).toContain("$3$");
  });

  it("points the classic slips at the misconception catalogue", () => {
    expect(step("2x+3=7", "2x=7+3").slip?.misconceptionId).toBe("sec.mathematics.mc.sign-not-changed-when-moving-terms");
    expect(step("(x+3)^2=25", "x^2+9=25").slip?.misconceptionId).toBe("sec.mathematics.mc.square-of-sum-as-sum-of-squares");
    expect(step("\\frac{x}{2}=6", "x=3").slip?.misconceptionId).toBe("sec.mathematics.mc.wrong-inverse-operation-when-rearranging");
    expect(step("\\log(x+3)=1", "\\log x+\\log3=1").slip?.misconceptionId).toBe("sec.mathematics.mc.log-laws-applied-to-the-numbers");
  });

  it("never gives away a lost solution", () => {
    expect(step("(x-2)(x-3)=0", "x=2").message).not.toMatch(/3/);
    expect(step("x^2=9", "x=3").message).not.toMatch(/-3|−3/);
  });
});

describe("squaring both sides", () => {
  const radical = solve("\\sqrt{x}=x-2");

  it("is allowed with a caution, because it can add a solution", () => {
    const result = checkWork(radical, ["x=(x-2)^2"]);
    expect(result.lines[0]!.status).toBe("caution");
  });

  it("flags an answer that keeps the root that does not fit", () => {
    const result = checkWork(radical, ["x=(x-2)^2", "x=x^2-4x+4", "x^2-5x+4=0", "(x-1)(x-4)=0", "x=1\\text{ or }x=4"]);
    expect(result.lines.slice(0, 4).map((l) => l.status)).toEqual(["caution", "ok", "ok", "ok"]);
    expect(result.lines[4]!.status).toBe("wrong");
    expect(result.solved).toBe(false);
  });

  it("accepts rejecting that root, since the answer then fits the question", () => {
    const result = checkWork(radical, ["x=(x-2)^2", "x^2-5x+4=0", "x=1\\text{ or }x=4", "x=4"]);
    expect(result.lines[2]!.status).toBe("wrong");
    const fixed = checkWork(radical, ["x=(x-2)^2", "x^2-5x+4=0", "x=4"]);
    expect(fixed.solved).toBe(true);
  });
});

describe("a whole solution", () => {
  it("solves a quadratic line by line", () => {
    const result = checkWork(solve("x^2-5x+6=0"), ["(x-2)(x-3)=0", "x-2=0\\text{ or }x-3=0", "x=2\\text{ or }x=3"]);
    expect(result.lines.map((l) => l.status)).toEqual(["ok", "ok", "ok"]);
    expect(result.solved).toBe(true);
    expect(result.lines[2]!.final).toBe(true);
  });

  it("is not solved until the line is an answer", () => {
    expect(checkWork(solve("x^2-5x+6=0"), ["(x-2)(x-3)=0"]).solved).toBe(false);
    expect(checkWork(solve("2x=4"), ["x=\\frac{4}{2}"]).solved).toBe(false);
  });

  it("judges only the first wrong line; later lines wait", () => {
    const result = checkWork(solve("2x+3=7"), ["2x=7+3", "x=5"]);
    expect(result.lines.map((l) => l.status)).toEqual(["wrong", "waiting"]);
    expect(result.lines[1]!.message).toBe("Fix line 1 first.");
    expect(result.firstProblem).toBe(0);
  });

  it("compares line 3 with line 2, not with the question", () => {
    const result = checkWork(solve("2x+3=7"), ["2x=4", "x=4"]);
    expect(result.lines[1]!.message).toMatch(/^Line 2 doesn't follow from line 1\./);
  });

  it("says when a line can't be read or isn't an equation", () => {
    expect(checkWork(solve("2x=4"), ["x="]).lines[0]!.status).toBe("unreadable");
    expect(checkWork(solve("2x=4"), ["2x"]).lines[0]!.message).toMatch(/= sign/);
    expect(checkWork(solve("2x=4"), ["x<2"]).lines[0]!.message).toMatch(/not an inequality/);
  });
});

describe("evaluate problems", () => {
  const evaluate = (start: string): CheckableProblem => ({ kind: "evaluate", start });

  it.each([
    ["16^{\\frac34}", ["(\\sqrt[4]{16})^3", "2^3", "8"]],
    ["(\\sqrt5+\\sqrt2)^2", ["5+2\\sqrt{10}+2", "7+2\\sqrt{10}"]],
    ["\\log_2 8", ["\\log_2 2^3", "3"]],
    ["16^{-\\frac12}", ["\\frac{1}{\\sqrt{16}}", "\\frac14"]],
    ["\\frac{2}{3}+\\frac{1}{4}", ["\\frac{8}{12}+\\frac{3}{12}", "\\frac{11}{12}"]],
  ])("%s solved step by step", (start, lines) => {
    const result = checkWork(evaluate(start), lines);
    expect(result.lines.every((l) => l.status === "ok")).toBe(true);
    expect(result.solved).toBe(true);
  });

  it("accepts a chain written on one line", () => {
    expect(checkWork(evaluate("16^{\\frac34}"), ["2^3=8"]).solved).toBe(true);
  });

  it("does not count the question rewritten as an answer", () => {
    expect(checkWork(evaluate("16^{\\frac34}"), ["16^{0.75}"]).solved).toBe(false);
  });

  it("names a sign slip, a squared bracket and an index-law slip", () => {
    expect(checkWork(evaluate("3-5"), ["2"]).lines[0]!.slip?.kind).toBe("sign-flip");
    expect(checkWork(evaluate("(\\sqrt5+\\sqrt2)^2"), ["7"]).lines[0]!.slip?.kind).toBe("square-of-sum");
    expect(checkWork(evaluate("16^{\\frac34}"), ["12"]).lines[0]!.slip?.kind).toBe("index-law");
    expect(checkWork(evaluate("\\frac{6+4}{2}"), ["8"]).lines[0]!.slip?.kind).toBe("fraction-cancel");
    expect(checkWork(evaluate("\\frac{3+5}{3+7}"), ["\\frac57"]).lines[0]!.slip?.kind).toBe("fraction-cancel");
    expect(checkWork(evaluate("\\log 8+\\log 125"), ["\\log 133"]).lines[0]!.slip?.kind).toBe("log-of-sum");
  });
});

describe("answer forms", () => {
  const evaluate = (start: string): CheckableProblem => ({ kind: "evaluate", start });
  it.each([
    ["(3 \\times 10^{5}) \\times (4 \\times 10^{-2})", "1.2\\times10^4"],
    ["\\frac{6.4 \\times 10^{-3}}{1.6 \\times 10^{2}}", "4\\times10^{-5}"],
    ["\\sin120^\\circ", "\\frac{\\sqrt3}{2}"],
    ["\\frac{2}{3}+\\frac{3}{4}", "1\\frac{5}{12}"],
    ["\\frac{2}{3}+\\frac{3}{4}", "\\frac{17}{12}"],
    ["\\sqrt{6}\\times\\sqrt{3}", "3\\sqrt2"],
  ])("%s ends at %s", (start, answer) => {
    expect(checkWork(evaluate(start), [answer]).solved).toBe(true);
  });

  it("wants a fraction in its lowest terms", () => {
    expect(checkWork(evaluate("\\frac{2}{3}+\\frac{3}{4}"), ["\\frac{34}{24}"]).solved).toBe(false);
  });

  it("reads plain-text maths from older papers", () => {
    const result = checkWork(solve("y - 11\\sqrt{y} + 24 = 0", "y"), ["\\sqrt{y}=3\\text{ or }\\sqrt{y}=8", "y=9\\text{ or }y=64"]);
    expect(result.solved).toBe(true);
  });
});
