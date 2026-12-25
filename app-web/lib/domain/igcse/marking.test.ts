import { describe, expect, it } from "vitest";
import { paperAnswerSchema, toPublicAnswer } from "@/lib/content/paper-question-schema";
import { keyIsMarkedRight, markAnswer, marksFor, tickable, type Verdict } from "./marking";
import { roundTo } from "./number";
import { readBox } from "./typed";

const key = (raw: Record<string, unknown>) => paperAnswerSchema.parse(raw);
const verdict = (raw: Record<string, unknown>, ...typed: string[]): Verdict => markAnswer(key(raw), typed).verdict;
type Row = [typed: string, verdict: Verdict];

describe("a number", () => {
  const table = (name: string, raw: Record<string, unknown>, rows: Row[]) =>
    describe(name, () => {
      it.each(rows)("%s is %s", (typed, expected) => expect(verdict({ kind: "number", ...raw }, typed)).toBe(expected));
    });

  table("12.4659… to 3 significant figures", { value: "12.4659213", accuracy: "3sf", after: "cm²" }, [
    ["12.5", "right"], ["12.47", "right"], ["12.4659", "right"], ["12.46", "right"], ["12.5 cm²", "right"], ["12.5cm2", "right"], ["12.5 cm^2", "right"], ["12.50", "right"],
    ["12", "nearly"], ["12.4", "wrong"], ["12.48", "wrong"], ["12.6", "wrong"], ["10", "wrong"], ["125", "wrong"], ["-12.5", "wrong"], ["", "blank"], ["12,5", "unreadable"], ["12.5 m", "unreadable"],
  ]);
  table("50π/3 to 3 significant figures", { value: "50*pi/3", accuracy: "3sf" }, [["52.4", "right"], ["52.36", "right"], ["52.37", "right"], ["50π/3", "right"], ["52", "nearly"], ["52.3", "wrong"]]);
  table("a value where 3.142 rounds the other way", { value: "3.9629*pi", accuracy: "3sf" }, [["12.4", "right"], ["12.5", "right"], ["12.6", "wrong"]]);
  table("a big number", { value: "12465.9", accuracy: "3sf" }, [["12500", "right"], ["12 500", "right"], ["12,500", "right"], ["12470", "right"], ["12466", "right"], ["1.25 x 10^4", "right"], ["12000", "nearly"], ["12400", "wrong"], ["13000", "wrong"]]);
  table("a small number", { value: "0.0040951", accuracy: "3sf" }, [["0.0041", "right"], ["0.00410", "right"], [".0041", "right"], ["4.1×10⁻³", "right"], ["0.004095", "right"], ["0.004", "wrong"], ["0.04", "wrong"]]);
  table("an angle", { value: "35.2644", accuracy: "1dp", after: "°" }, [["35.3", "right"], ["35.3°", "right"], ["35.3 degrees", "right"], ["35.26", "right"], ["35", "nearly"], ["35.2", "wrong"], ["36", "wrong"]]);
  table("two decimal places because the question says so", { value: "1234.5678", accuracy: { dp: 2 }, before: "£" }, [["1234.57", "right"], ["£1234.57", "right"], ["£1,234.57", "right"], ["1234.5678", "nearly"], ["1234.6", "nearly"], ["1234.56", "wrong"], ["1235", "nearly"]]);
  table("money with a nought at the end", { value: "12.499", accuracy: { dp: 2 } }, [["12.50", "right"], ["12.5", "right"]]);
  table("two significant figures because the question says so", { value: "0.04567", accuracy: { sf: 2 } }, [["0.046", "right"], ["0.0457", "nearly"], ["0.045", "wrong"], ["0.05", "wrong"]]);
  table("to the nearest whole number", { value: "37.6", accuracy: { dp: 0 } }, [["38", "right"], ["37.6", "nearly"], ["37", "wrong"], ["40", "wrong"]]);
  table("exact, a whole number", { value: "2004" }, [["2004", "right"], ["2004.0", "right"], ["2 004", "right"], ["x = 2004", "right"], ["2000", "wrong"], ["2005", "wrong"], ["2004 or so", "unreadable"], ["2x", "unreadable"], ["1/0", "unreadable"]]);
  table("exact, a third", { value: "1/3" }, [["1/3", "right"], ["2/6", "right"], ["0.333", "nearly"], ["0.3333333", "nearly"], ["0.33", "wrong"], ["0.334", "wrong"]]);
  table("a fraction in its simplest form", { value: "9/4", form: "simplest-fraction" }, [["9/4", "right"], ["2 1/4", "right"], ["18/8", "nearly"], ["2 2/8", "nearly"], ["2.25", "nearly"], ["-9/4", "wrong"], ["4/9", "wrong"]]);
  table("a negative fraction", { value: "-3/4", form: "simplest-fraction" }, [["-3/4", "right"], ["-(3/4)", "right"], ["-6/8", "nearly"], ["3/4", "wrong"]]);
  table("a surd", { value: "2*sqrt(5)", form: "surd" }, [["2√5", "right"], ["2sqrt5", "right"], ["2*sqrt(5)", "right"], ["√5*2", "right"], ["√20", "nearly"], ["10/√5", "nearly"], ["4.47", "nearly"], ["4.5", "wrong"], ["2√3", "wrong"]]);
  table("a surd over a number", { value: "(1+sqrt(5))/2", form: "surd" }, [["(1+√5)/2", "right"], ["(2+2√5)/4", "nearly"], ["1/2+√5/2", "right"], ["1+√5/2", "wrong"]]);
  table("a surd with the root moved up", { value: "3*sqrt(2)/2", form: "surd" }, [["3√2/2", "right"], ["(3√2)/2", "right"], ["3/√2", "nearly"], ["6√2/4", "nearly"]]);
  table("standard form", { value: "4.1*10^(-3)", form: "standard-form" }, [["4.1 x 10^-3", "right"], ["4.1×10⁻³", "right"], ["4.1*10^(-3)", "right"], ["0.0041", "nearly"], ["41 x 10^-4", "nearly"], ["4.1 x 10^3", "wrong"]]);
  table("standard form to 3 significant figures", { value: "6.02345*10^23", form: "standard-form", accuracy: "3sf" }, [["6.02 x 10^23", "right"], ["6.023 x 10^23", "right"], ["6.0 x 10^23", "nearly"], ["602 x 10^21", "nearly"]]);
  table("in terms of π", { value: "36*pi", form: "in-pi" }, [["36π", "right"], ["36pi", "right"], ["36 Pi", "right"], ["113", "nearly"], ["113.1", "nearly"], ["36", "wrong"], ["18π", "wrong"]]);
  table("read from a graph", { value: "2.6", range: [2.5, 2.7] }, [["2.5", "right"], ["2.7", "right"], ["2.63", "right"], ["2.75", "wrong"], ["x = 2.6", "right"]]);
  table("nought", { value: "0" }, [["0", "right"], ["0.1", "wrong"]]);

  it("never calls a zero right for a small number", () => expect(verdict({ kind: "number", value: "0.0000041" }, "0")).toBe("wrong"));
  it("says kindly why", () => {
    expect(markAnswer(key({ kind: "number", value: "12.4659", accuracy: "3sf" }), ["12.4"]).note).toMatch(/Very close/);
    expect(markAnswer(key({ kind: "number", value: "12.4659", accuracy: "3sf" }), ["12"]).note).toMatch(/3 significant figures/);
    expect(markAnswer(key({ kind: "number", value: "36*pi", form: "in-pi" }), ["113"]).note).toMatch(/leave π/);
  });
});

describe("several numbers", () => {
  const roots = { kind: "numbers", values: ["-2", "3/2"] };
  it.each([
    [["-2", "1.5"], "right"], [["3/2", "-2"], "right"], [["-2, 1.5"], "right"], [["-2 and 1.5", ""], "right"], [["x = -2", "x = 1.5"], "right"],
    [["-2", ""], "wrong"], [["-2", "-2"], "wrong"], [["2", "1.5"], "wrong"], [["", ""], "blank"], [["-2", "?"], "unreadable"],
  ] as Array<[string[], Verdict]>)("roots typed as %j are %s", (typed, expected) => expect(verdict(roots, ...typed)).toBe(expected));

  it("keeps labelled answers in their places", () => {
    const pair = { kind: "numbers", values: ["3", "-1"], labels: ["x", "y"] };
    expect(verdict(pair, "3", "-1")).toBe("right");
    expect(verdict(pair, "x = 3", "y=-1")).toBe("right");
    expect(verdict(pair, "-1", "3")).toBe("wrong");
  });
  it("reads ± as both", () => expect(verdict({ kind: "numbers", values: ["-3", "3"] }, "±3")).toBe("right"));
  it("rounds each", () => {
    const angles = { kind: "numbers", values: ["35.264", "144.736"], accuracy: "1dp", after: "°" };
    expect(verdict(angles, "144.7°", "35.3")).toBe("right");
    expect(verdict(angles, "145", "35.3")).toBe("nearly");
    expect(verdict(angles, "145", "35.2")).toBe("wrong");
  });
  it("finds the pairing that works, not the first that fits", () => {
    expect(verdict({ kind: "numbers", values: ["12.46", "12.5"], accuracy: "3sf" }, "12.5", "12.46")).toBe("right");
  });
});

describe("an expression", () => {
  const table = (name: string, raw: Record<string, unknown>, rows: Row[]) =>
    describe(name, () => {
      it.each(rows)("%s is %s", (typed, expected) => expect(verdict({ kind: "expression", ...raw }, typed)).toBe(expected));
    });
  table("any form", { value: "3*x^2-5*x" }, [["3x^2 - 5x", "right"], ["x(3x-5)", "right"], ["-5x + 3x²", "right"], ["3X^2-5X", "right"], ["y = 3x^2-5x", "right"], ["3x^2+5x", "wrong"], ["3x^2", "wrong"], ["3y^2-5y", "wrong"], ["3x^2-", "unreadable"], ["(3x^2-5x", "unreadable"], ["", "blank"]]);
  table("expanded", { value: "x^2+x-6", form: "expanded" }, [["x^2+x-6", "right"], ["-6 + x + x²", "right"], ["x^2+3x-2x-6", "nearly"], ["(x+3)(x-2)", "nearly"], ["x^2+x+6", "wrong"]]);
  table("factorised", { value: "2*x*(x+3)*(x-2)", form: "factorised" }, [["2x(x+3)(x-2)", "right"], ["2x(x-2)(x+3)", "right"], ["x(2x+6)(x-2)", "nearly"], ["2(x^2+3x)(x-2)", "nearly"], ["2x^3+2x^2-12x", "nearly"], ["2x(x-3)(x+2)", "wrong"]]);
  table("a difference of two squares", { value: "(3*x+4)*(3*x-4)", form: "factorised" }, [["(3x-4)(3x+4)", "right"], ["9x^2-16", "nearly"], ["(4+3x)(3x-4)", "right"]]);
  table("simplified", { value: "(x+3)/(x-2)", form: "simplified" }, [["(x+3)/(x-2)", "right"], ["(3+x)/(x-2)", "right"], ["(x+3)(x+1)/((x-2)(x+1))", "nearly"], ["(2x+6)/(2x-4)", "nearly"], ["(x-3)/(x-2)", "wrong"]]);
  table("indices", { value: "4*x^3*y^(-2)", form: "simplified" }, [["4x^3/y^2", "right"], ["4x³y⁻²", "right"], ["4x^3y^-2", "right"], ["2x^3*2/y^2", "nearly"], ["4x^3y^2", "wrong"]]);
  table("a formula turned round", { value: "sqrt((A-3)/pi)", before: "r =" }, [["√((A-3)/π)", "right"], ["r = sqrt((A-3)/pi)", "right"], ["√(A-3)/√π", "right"], ["√(A-3)/π", "wrong"]]);
  table("two capitals that differ", { value: "a+A" }, [["a+A", "right"], ["2a", "wrong"]]);
  table("vectors in a and b", { value: "(2*a+b)/3" }, [["1/3(2a+b)", "right"], ["2/3a + 1/3b", "right"], ["2a+b/3", "wrong"]]);
  it("names a letter that does not belong", () => expect(markAnswer(key({ kind: "expression", value: "2*n+1" }), ["2x+1"]).note).toMatch(/no x/));
});

describe("an inequality", () => {
  it.each([
    ["x > 3", "x > 3", "right"], ["x > 3", "3 < x", "right"], ["x > 3", "X>3", "right"], ["x > 3", "x > 6/2", "right"], ["x > 3", "2x > 6", "nearly"], ["x > 3", "x >= 3", "wrong"], ["x > 3", "x < 3", "wrong"], ["x > 3", "x > 3.01", "wrong"], ["x > 3", "3", "unreadable"], ["x > 3", "x = 3", "unreadable"], ["x > 3", "", "blank"],
    ["-2 <= x < 5", "-2 ≤ x < 5", "right"], ["-2 <= x < 5", "5 > x >= -2", "right"], ["-2 <= x < 5", "x >= -2 and x < 5", "right"], ["-2 <= x < 5", "x < 5, x => -2", "right"], ["-2 <= x < 5", "-2 < x < 5", "wrong"], ["-2 <= x < 5", "x < 5", "wrong"], ["-2 <= x < 5", "-2 < x > 5", "unreadable"],
    ["x <= 10/3", "x ≤ 10/3", "right"], ["x <= 10/3", "x ≤ 3 1/3", "right"], ["x <= 10/3", "x <= 3.33", "nearly"],
    ["y >= 2x+1", "y ≥ 2x + 1", "right"], ["y >= 2x+1", "2x - y <= -1", "right"], ["y >= 2x+1", "y ≤ 2x + 1", "wrong"],
    ["n < -4", "-4 > n", "right"], ["n < -4", "-n > 4", "nearly"],
  ] as Array<[string, string, Verdict]>)("for %s, %s is %s", (value, typed, expected) => expect(verdict({ kind: "inequality", value }, typed)).toBe(expected));
  it("says which part of it is wrong", () => expect(markAnswer(key({ kind: "inequality", value: "x > 3" }), ["x ≥ 3"]).note).toMatch(/end/));
});

describe("the rest", () => {
  it("marks a choice, and leaves a drawing to the student", () => {
    const choice = { kind: "choice", options: ["A", "B", "C"], correct: 2 };
    expect([verdict(choice, "2"), verdict(choice, "0"), verdict(choice, "")]).toEqual(["right", "wrong", "blank"]);
    expect(verdict({ kind: "written", model: "A smooth curve." }, "")).toBe("own");
  });

  const working = [
    { code: "B" as const, marks: 1, text: "a gradient" },
    { code: "M" as const, marks: 2, text: "a method" },
    { code: "A" as const, marks: 1, text: "a middle value" },
    { code: "M" as const, marks: 1, text: "another method" },
    { code: "A" as const, marks: 1, text: "the answer" },
  ];
  it("gives every mark for the right answer, one less for the wrong form, and offers only method marks otherwise", () => {
    const part = { marks: 6, working };
    expect([marksFor(part, "right"), marksFor(part, "nearly"), marksFor(part, "wrong"), marksFor(part, "unreadable")]).toEqual([6, 5, 0, 0]);
    expect([tickable(part, "right"), tickable(part, "nearly"), tickable(part, "wrong"), tickable(part, "blank"), tickable(part, "unreadable")]).toEqual([[], [], [0, 1, 3], [0, 1, 3], []]);
    expect(tickable(part, "own")).toEqual([0, 1, 2, 3, 4]);
    expect(tickable({ working: [{ code: "B", marks: 1, text: "the answer" }] }, "wrong")).toEqual([]);
  });

  it("reads a box the same way before marking, and says how to write it", () => {
    const number = toPublicAnswer(key({ kind: "number", value: "3", after: "cm" }));
    expect(readBox(number, " ")).toBeNull();
    expect(readBox(number, "x = 3 1/2 cm")).toEqual({ ok: true, latex: "3\\tfrac{1}{2}" });
    const hint = (text: string) => { const r = readBox(number, text); return r && !r.ok ? r.hint : ""; };
    expect(hint("3,5")).toMatch(/point/);
    expect(hint("(3+2")).toMatch(/bracket/);
    expect(hint("3 metres")).toMatch(/unit/);
    expect(hint("3 5")).toMatch(/gap/);
    expect(hint("3+")).toMatch(/part of the way/);
    expect(readBox(toPublicAnswer(key({ kind: "inequality", value: "x > 3" })), "-2<x≤5")).toEqual({ ok: true, latex: "-2 < x \\leq 5" });
  });

  it("knows a key that would not mark itself right", () => {
    expect(keyIsMarkedRight(key({ kind: "number", value: "50*pi/3", accuracy: "3sf" }))).toBe(true);
    expect(keyIsMarkedRight(key({ kind: "expression", value: "4*x+7*x", form: "simplified" }))).toBe(false);
    expect(keyIsMarkedRight(key({ kind: "number", value: "sqrt(20)", form: "surd" }))).toBe(false);
    expect(keyIsMarkedRight(key({ kind: "numbers", values: ["1", "2"] }))).toBe(true);
  });

  it("rounds halves up", () => expect([roundTo(2.675, 0.01), roundTo(12.25, 0.1), roundTo(-2.5, 1), roundTo(99.96, 0.1)]).toEqual([2.68, 12.3, -3, 100]));
});

describe("an exact root asked for without saying how", () => {
  const key = { kind: "number", value: "sqrt(954)", accuracy: "exact", after: "cm" } as const;
  it.each([["√954", "right"], ["3√106", "right"], ["sqrt(954) cm", "right"], ["30.9", "nearly"]])("%s is %s", (typed, verdict) => expect(markAnswer(key, [typed]).verdict).toBe(verdict));
});
