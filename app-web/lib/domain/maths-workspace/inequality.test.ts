import { describe, expect, it } from "vitest";
import { checkWork, type CheckableProblem } from "./check";
import { quickHint } from "./hints";
import { readInequality, spansOf } from "./inequality";
import { numberLine } from "./number-line";
import type { KeyedProblem } from "./problems";
import { hintGivesAway } from "./tutor-hint";

const problem = (start: string, variable = "x"): CheckableProblem => ({ kind: "inequality", start, variable });
const check = (start: string, ...lines: string[]) => checkWork(problem(start), lines);
const slipOf = (start: string, ...lines: string[]) => {
  const found = check(start, ...lines);
  return found.firstProblem === null ? null : found.lines[found.firstProblem]!.slip?.kind;
};
const spans = (latex: string) => {
  const line = readInequality(latex);
  return typeof line === "string" ? line : spansOf(line, "x")!.map((s) => `${s.fromIn ? "[" : "("}${s.from ?? "-inf"},${s.to ?? "inf"}${s.toIn ? "]" : ")"}`).join(" ");
};

describe("what a line allows", () => {
  it.each([
    ["x>3", "(3,inf)"],
    ["3\\lt x", "(3,inf)"],
    ["-2x\\ge8", "(-inf,-4]"],
    ["5-x\\leq2", "[3,inf)"],
    ["\\frac{2x+1}{3}\\le5", "(-inf,7]"],
    ["2<3x-1<8", "(1,3)"],
    ["2x+1>5\\text{ and }x-3<2", "(2,5)"],
    ["x<-3\\text{ or }x>6", "(-inf,-3) (6,inf)"],
    ["x>2\\text{ or }x>5", "(2,inf)"],
    ["x^2-x-6<0", "(-2,3)"],
    ["(x-3)^2\\le0", "[3,3]"],
    ["(x-3)^2>0", "(-inf,3) (3,inf)"],
    ["x^2<-1", ""],
    ["x+1>x", "(-inf,inf)"],
    ["\\frac{1}{x}>2", "(0,0.5)"],
    ["x\\text{ is less than or equal to }3", "(-inf,3]"],
  ])("%s", (latex, set) => expect(spans(latex)).toBe(set));
  it.each(["x>", "1<x>3", "x>2,x<5", "x<1<2<3"])("says why %s cannot be read", (latex) => {
    expect(typeof readInequality(latex)).toBe("string");
  });
});

describe("checking the working", () => {
  it.each([
    ["2x-3<7", ["2x<10", "x<5"]],
    ["3(x-2)\\le5x+4", ["3x-6\\le5x+4", "-6-4\\le5x-3x", "-10\\le2x", "-5\\le x"]],
    ["5-3x\\ge14", ["-3x\\ge9", "x\\le-3"]],
    ["\\frac{2x+1}{3}\\le5", ["2x+1\\le15", "2x\\le14", "x\\le7"]],
    ["2<4-x<6", ["-2<-x<2", "2>x>-2", "-2<x<2"]],
    ["2x+1>5\\text{ and }x-3<2", ["2x>4", "x>2", "x<5", "2<x<5"]],
    ["2x+1>5\\text{ and }x-3<2", ["x>2\\text{ and }x<5"]],
    ["x^2-x-6<0", ["(x-3)(x+2)<0", "(x-3)(x+2)=0", "x=3\\text{ or }x=-2", "-2<x<3"]],
    ["x^2-3x>18", ["x^2-3x-18>0", "(x-6)(x+3)>0", "x<-3\\text{ or }x>6"]],
    ["4x+5<3", ["4x<-2", "x<-\\frac{1}{2}"]],
  ])("follows %s to the end", (start, lines) => {
    const found = check(start, ...lines);
    expect(found.lines.map((l) => l.message).filter(Boolean)).toEqual([]);
    expect(found.solved).toBe(true);
    expect(found.solution?.length).toBeGreaterThan(0);
  });

  it("is not finished by half of a pair, an unsimplified number, or something said twice", () => {
    expect(check("2x+1>5\\text{ and }x-3<2", "x>2").solved).toBe(false);
    expect(check("2x<10", "x<\\frac{10}{2}").solved).toBe(false);
    expect(check("2x<10", "x<5\\text{ and }x<7").solved).toBe(false);
  });

  it.each([
    ["-2x>8", ["x>-4"], "sign-not-turned"],
    ["5-x\\le2", ["-x\\le-3", "x\\le3"], "sign-not-turned"],
    ["-3(x-2)\\ge15", ["x-2\\ge-5"], "sign-not-turned"],
    ["\\frac{x}{-4}<2", ["x<-8"], "sign-not-turned"],
    ["2<4-x<6", ["-2<-x<2", "2<x<-2"], "sign-not-turned"],
    ["2x>-6", ["x<-3"], "sign-turned-needlessly"],
    ["x+5>9", ["x<4"], "sign-turned-needlessly"],
    ["3>x+1", ["x+1>3"], "sides-swapped"],
    ["3x\\le12", ["x<4"], "end-changed"],
    ["2x+3<7", ["2x<10"], "sign-moved"],
    ["x^2>9", ["x>3"], "lost-negative-root"],
    ["(x-3)(x+2)<0", ["x<-2\\text{ or }x>3"], "wrong-part"],
    ["\\frac{1}{x}>2", ["1>2x"], "multiplied-by-letter"],
  ])("%s then %j is %s", (start, lines, kind) => {
    expect(slipOf(start, ...lines)).toBe(kind);
  });

  it("says what was done, and points to the known mistake", () => {
    const { lines } = check("-2x>8", "x>-4");
    expect(lines[0]!.message).toBe("Line 1 doesn't follow from the question. You divided both sides by $−2$. Multiplying or dividing by a negative number turns the inequality sign round.");
    expect(lines[0]!.slip!.misconceptionId).toBe("sec.mathematics.mc.inequality-sign-not-reversed-for-negative");
  });

  it("names the number divided by in full, however the arithmetic rounds", () => {
    expect(check("5-3x\\ge14", "-3x\\ge9", "x\\ge-3").lines[1]!.message).toContain("divided both sides by $−3$.");
    expect(check("-7x<21", "x<-3").lines[0]!.message).toContain("divided both sides by $−7$.");
  });

  it("wants a sign, and lets a tried number stand beside the working", () => {
    expect(check("2x<10", "x=5").lines[0]!.message).toContain("This is an inequality");
    expect(check("2x<10", "2(4)<10", "x<5")).toMatchObject({ solved: true });
  });
});

describe("hints", () => {
  const hint = (start: string, ...lines: string[]) => quickHint({ ...problem(start), ref: "q:x", statement: "" }, lines, check(start, ...lines)).text;
  it("asks about the sign only when the number in front is negative", () => {
    expect(hint("-2x>8")).toContain("what must happen to the sign");
    expect(hint("8<-2x")).toContain("what must happen to the sign");
    expect(hint("2x>8")).not.toContain("sign");
  });
  it("fits the shape of the line", () => {
    expect(hint("2<3x-1<8")).toContain("three parts");
    expect(hint("2x+1>5\\text{ and }x-3<2")).toContain("on its own first");
    expect(hint("(x-3)(x+2)<0")).toContain("number line");
    expect(hint("x^2-3x>18")).toContain("other side is 0");
    expect(hint("4x+1\\ge2x+9")).toContain("Collect");
  });
  it("throws away a tutor's hint that states the answer", () => {
    const keyed = { ...problem("-2x>8"), ref: "q:x", statement: "", answer: [-4] } as KeyedProblem;
    expect(hintGivesAway("So $x < -4$.", keyed)).toBe(true);
    expect(hintGivesAway("That leaves $-4 \\gt x$.", keyed)).toBe(true);
    expect(hintGivesAway("You have $-2x > 8$. What happens when you divide by $-2$?", keyed)).toBe(false);
  });
});

describe("the number line", () => {
  it("shows open and filled circles, and says so", () => {
    const line = numberLine([{ from: -2, to: 3, fromIn: false, toIn: true }]);
    expect(line).toMatchObject({ from: -4, to: 5, ends: [{ at: -2, label: "−2", filled: false }, { at: 3, label: "3", filled: true }] });
    expect(line.words).toBe("Number line: an open circle at −2 and a filled circle at 3, with everything between them.");
    expect(numberLine([{ from: 118, to: null, fromIn: true, toIn: false }])).toMatchObject({ from: 116, to: 120 });
    expect(numberLine([{ from: null, to: -0.5, fromIn: false, toIn: false }]).ends[0]!.label).toBe("−1/2");
  });
});
