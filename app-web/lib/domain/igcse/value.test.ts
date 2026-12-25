import { describe, expect, it } from "vitest";
import { readMaths, readNumber } from "./value";

describe("reading typed maths", () => {
  it.each([
    ["3/8", 0.375], ["2√5", 2 * Math.sqrt(5)], ["36pi", 36 * Math.PI], ["36π", 36 * Math.PI], ["-3^2", -9], ["(-3)^2", 9], ["2.5 x 10^4", 25_000],
    ["4.1 × 10⁻³", 0.0041], ["12 000", 12_000], ["1,250,000", 1_250_000], ["8^(-2/3)", 0.25], ["(5+3sqrt(2))/7", (5 + 3 * Math.SQRT2) / 7], ["∛27", 3], ["3 1/2", 3.5], ["-2 1/4", -2.25], ["2^3^2", 512], ["10/2pi", 5 * Math.PI],
  ])("%s", (text, value) => expect(readNumber(text)).toBeCloseTo(value, 10));

  it("multiplies letters and brackets side by side", () => {
    expect(readMaths("(x+3)(x-2)")!.at({ x: 5 })).toBe(24);
    expect(readMaths("3x²y")!.at({ x: 2, y: 5 })).toBe(60);
    expect(readMaths("x(x+1)/2")!.at({ x: 4 })).toBe(10);
  });

  it.each(["", "3+", "(2", "2)", "x=3", "4..2", "3 5", "x2", "alert(1)#"])("refuses %s", (text) => expect(readMaths(text)).toBeNull());
  it("has no value while a letter is left", () => expect(readNumber("2x")).toBeNull());

  it.each([
    ["3/8", "\\frac{3}{8}"], ["10/2pi", "\\frac{10}{2}\\pi"], ["(5+3√2)/7", "\\frac{5 + 3\\sqrt{2}}{7}"], ["(x+3)(x-2)", "\\left(x + 3\\right)\\left(x - 2\\right)"],
    ["2.5x10^4", "2.5 \\times 10^{4}"], ["3 1/2", "3\\tfrac{1}{2}"], ["x^(2/3)", "x^{\\frac{2}{3}}"], ["(x+1)(x+2)/3", "\\frac{\\left(x + 1\\right)\\left(x + 2\\right)}{3}"], ["Sqrt5", "\\sqrt{5}"], ["(2/3)^2", "\\left(\\frac{2}{3}\\right)^{2}"],
  ])("shows %s back as it was read", (text, latex) => expect(readMaths(text)!.latex).toBe(latex));
  it("keeps the form as written", () => expect(readMaths("-3(x-2)")!.json).toEqual(["Multiply", -3, ["Subtract", "x", 2]]));
  it("reads what a phone types", () => expect(readNumber("2½")).toBe(2.5));
});
