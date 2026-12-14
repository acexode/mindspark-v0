import { describe, expect, it } from "vitest";
import { latexToSpeech } from "./latex";

describe("latexToSpeech", () => {
  it.each([
    ["x^2 + 3x - 4 = 0", "x squared plus 3 x minus 4 equals 0"],
    ["a^3", "a cubed"],
    ["x^{n}", "x to the power n"],
    ["\\frac{a}{b}", "a over b"],
    ["\\frac{x+1}{x-1}", "x plus 1, all over x minus 1"],
    ["\\sqrt{b^2 - 4ac}", "the square root of b squared minus 4 a c"],
    ["\\sqrt[3]{27}", "the cube root of 27"],
    ["x = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}", "x equals minus b plus or minus the square root of b squared minus 4 a c, all over 2 a"],
    ["\\sin^{-1}(0.5) = 30^\\circ", "inverse sine open bracket 0.5 close bracket equals 30 degrees"],
    ["\\sum_{i=1}^{n} i^2", "the sum from i equals 1 to n of i squared"],
    ["\\int_0^1 x\\,dx", "the integral from 0 to 1 of x d x"],
    ["\\lim_{x \\to 0} \\frac{\\sin x}{x}", "the limit as x tends to 0 of sine x, all over x"],
    ["f(x) = 2x + 1", "f of x, equals 2 x plus 1"],
    ["\\log_2 8 = 3", "log base 2 of 8 equals 3"],
    ["a_{n+1} = a_n + d", "a sub n plus 1, equals a n plus d"],
    ["\\binom{5}{2}", "5 choose 2"],
    ["(x+1)^2", "open bracket x plus 1 close bracket squared"],
    ["3.5 \\times 10^{4}", "3.5 times 10 to the power 4"],
    ["\\bar{x}", "x bar"],
    ["\\theta + \\varepsilon", "theta plus epsilon"],
    ["17 \\div 12 = 1\\frac{5}{12}", "17 divided by 12 equals 1 and 5 over 12"],
    ["75\\%", "75 percent"],
  ])("reads %s", (latex, speech) => {
    expect(latexToSpeech(latex)).toBe(speech);
  });

  it("keeps the spacing of \\text and reads ion charges", () => {
    expect(latexToSpeech("\\text{NaCl} \\rightarrow \\text{Na}^+ + \\text{Cl}^-")).toBe("NaCl gives Na plus plus Cl minus");
    expect(latexToSpeech("\\Delta H = -286\\text{ kJ mol}^{-1}")).toBe("delta H equals minus 286 kJ mol to the power minus 1");
  });

  it("reads a matrix cell by cell and drops spacing commands", () => {
    expect(latexToSpeech("\\left( \\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix} \\right)")).toBe("open bracket 1, 2, 3, 4, close bracket");
  });

  it("reads an unknown command by name and survives unbalanced braces", () => {
    expect(latexToSpeech("\\widget x")).toBe("widget x");
    expect(() => latexToSpeech("\\frac{a}{")).not.toThrow();
    expect(() => latexToSpeech("x}^{")).not.toThrow();
  });
});
