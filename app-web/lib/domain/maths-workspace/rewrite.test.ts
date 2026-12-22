import { describe, expect, it } from "vitest";
import { checkWork, type CheckableProblem } from "./check";
import { plainExpression, readRewrite, rewriteGoal, rewriteHint, rewriteLeaks, type RewriteGoal } from "./rewrite";

const problem = (start: string, goal: RewriteGoal, key?: string): CheckableProblem => ({ kind: "rewrite", start, goal, key });
const check = (start: string, goal: RewriteGoal, key: string | undefined, lines: string[]) => checkWork(problem(start, goal, key), lines);

describe("equal lines are accepted and the last one finishes the work", () => {
  it.each<[string, RewriteGoal, string, string[]]>([
    ["4(a+2)-3(2-a)", "simplify", "7a+2", ["4a+8-6+3a", "4a+3a+8-6", "7a+2"]],
    ["6a+3b-2a+5b", "simplify", "4a+8b", ["6a-2a+3b+5b", "8b+4a"]],
    ["\\frac{x^2-9}{x^2+7x+12}", "simplify", "\\frac{x-3}{x+4}", ["\\frac{(x-3)(x+3)}{(x+3)(x+4)}", "\\frac{x-3}{x+4}"]],
    ["x^5\\times x^3", "simplify", "x^8", ["x^{5+3}", "x^8"]],
    ["\\frac{6x+9}{3}", "simplify", "2x+3", ["\\frac{6x}{3}+\\frac{9}{3}", "2x+3"]],
    ["1/(5x+5)+1/(7x+7)", "simplify", "12/(35x+35)", ["\\frac{7+5}{35(x+1)}", "\\frac{12}{35(x+1)}"]],
    ["(x+3)(x+5)", "expand", "x^2+8x+15", ["x^2+5x+3x+15", "x^2+8x+15"]],
    ["(2x-5)^2", "expand", "4x^2-20x+25", ["(2x-5)(2x-5)", "4x^2-10x-10x+25", "4x^2-20x+25"]],
    ["x^2+7x+12", "factorise", "(x+3)(x+4)", ["x^2+3x+4x+12", "x(x+3)+4(x+3)", "(x+4)(x+3)"]],
    ["3x^2-12", "factorise", "3(x-2)(x+2)", ["3(x^2-4)", "3(x+2)(x-2)"]],
    ["x^2-10x+25", "factorise", "(x-5)(x-5)", ["(x-5)^2"]],
    ["6x^2-14x-12", "factorise", "2(x-3)(3x+2)", ["2(3x^2-7x-6)", "2(3x^2-9x+2x-6)", "2(3x+2)(x-3)"]],
    ["1-(a-b)^2", "factorise", "(1-a+b)(1+a-b)", ["(1-(a-b))(1+(a-b))"]],
  ])("%s", (start, goal, key, lines) => {
    const work = check(start, goal, key, lines);
    expect(work.lines.map((l) => l.status)).toEqual(lines.map(() => "ok"));
    expect(work.lines.map((l) => Boolean(l.final))).toEqual(lines.map((_, i) => i === lines.length - 1));
    expect(work.answer).toBe(lines.at(-1));
  });

  it("never calls a right expansion or factorisation wrong", () => {
    for (let a = -4; a <= 4; a++) {
      for (let p = -7; p <= 7; p++) {
        for (const q of [-9, -2, 1, 6]) {
          if (a === 0) continue;
          const [brackets, long] = [`(${a}x+(${p}))(x+(${q}))`, `${a}x^2+(${a * q + p})x+(${p * q})`];
          expect(check(brackets, "expand", undefined, [`${a}x^2+(${a * q})x+(${p})x+(${p * q})`, long]).firstProblem).toBeNull();
          expect(check(long, "factorise", undefined, [brackets]).firstProblem).toBeNull();
        }
      }
    }
  });
});

describe("not finished yet", () => {
  it.each<[string, RewriteGoal, string, string]>([
    ["3x^2-12", "factorise", "3(x-2)(x+2)", "3(x^2-4)"],
    ["4x^2-16", "factorise", "4(x-2)(x+2)", "(2x-4)(2x+4)"],
    ["6x+9", "factorise", "3(2x+3)", "6x+9"],
    ["(x+3)(x+5)", "expand", "x^2+8x+15", "x^2+3x+5x+15"],
    ["4x+7x", "simplify", "11x", "7x+4x"],
    ["\\frac{6x+9}{3}", "simplify", "2x+3", "\\frac{3(2x+3)}{3}"],
    ["x^5\\times x^3", "simplify", "x^8", "x^{5}x^{3}"],
  ])("%s: %s", (start, goal, key, line) => {
    const work = check(start, goal, key, [line]);
    expect(work.lines[0]).toMatchObject({ status: "ok", final: false });
    expect(work.solved).toBe(false);
  });
});

describe("a line that has gone wrong is caught and named", () => {
  it.each<[string, RewriteGoal, string, string]>([
    ["5x-2(x-4)", "simplify", "5x-2x-8", "bracket-sign"],
    ["(x+3)^2", "expand", "x^2+9", "square-of-sum"],
    ["\\frac{6x+9}{3}", "simplify", "2x+9", "fraction-cancel"],
    ["x^5\\times x^3", "simplify", "x^{15}", "index-law"],
    ["x^6\\div x^2", "simplify", "x^3", "index-law"],
    ["6a+3b-2a", "simplify", "6a-2a", "dropped-term"],
    ["6a+3b-2a", "simplify", "6a+3b+2a", "sign-flip"],
    ["6x+9", "factorise", "2x+3", "lost-factor"],
    ["x^2+5x+6", "factorise", "(x+1)(x+6)", "expansion"],
    ["(x+3)(x+5)", "expand", "x^2+15", "expansion"],
    ["4x+7x", "simplify", "11x^2", "arithmetic"],
  ])("%s: %s → %s", (start, goal, line, kind) => {
    const { lines } = check(start, goal, undefined, [line]);
    expect(lines[0]).toMatchObject({ status: "wrong", slip: { kind } });
  });
  it("explains = 0 on an expression", () => {
    expect(check("x^2+5x+6", "factorise", undefined, ["(x+2)(x+3)=0"]).lines[0]!.message).toContain("not an equation");
  });
  it("takes a true sum on the side as a side note, not a mistake", () => {
    expect(check("x^2+5x+6", "factorise", "(x+2)(x+3)", ["2\\times3=6", "(x+2)(x+3)"])).toMatchObject({ solved: true, lines: [{ status: "unchecked" }, { status: "ok" }] });
  });
});

describe("reading the question", () => {
  it("knows what is asked and finds plain-text expressions", () => {
    expect(rewriteGoal("Factorize completely x² + 5x")).toBe("factorise");
    expect(rewriteGoal("Solve x + 1 = 2")).toBeNull();
    expect(plainExpression("Factorise completely x² + 5x + 6.")).toBe("x^2 + 5x + 6");
    expect(plainExpression("Simplify the ratio of boys to girls")).toBeNull();
    expect(plainExpression("Simplify 213₄ × 23₄ in base 4")).toBeNull();
  });
  it("offers a bank question only when its key is the same expression, finished", () => {
    expect(readRewrite("x^2+5x+6", "factorise", "(x+2)(x+3)")).not.toBeNull();
    expect(readRewrite("x^2+5x+6", "factorise", "(x+1)(x+6)")).toBeNull();
    expect(readRewrite("3x^2-12", "factorise", "3(x^2-4)")).not.toBeNull();
    expect(readRewrite("(x+2)(x+3)", "factorise", null)).toBeNull();
    expect(readRewrite("\\sqrt{75}", "simplify", null)).toBeNull();
  });
});

describe("hints", () => {
  it("name a method for the latest line", () => {
    expect(rewriteHint("x^2-49", "factorise")).toContain("difference of two squares");
    expect(rewriteHint("x^2+3x+5x+15", "expand")).toContain("collect the like terms");
    expect(rewriteHint("\\frac{x^2-9}{x+3}", "simplify")).toContain("Factorise the top");
  });
  it("spot a tutor reply that states the answer", () => {
    const p = problem("x^2+5x+6", "factorise", "(x+2)(x+3)");
    expect(rewriteLeaks("You get $(x+3)(x+2)$.", p)).toBe(true);
    expect(rewriteLeaks("Look at $x^2+5x+6$ again: which pair multiplies to $6$?", p)).toBe(false);
  });
});
