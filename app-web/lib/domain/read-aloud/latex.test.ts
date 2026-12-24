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

  it("reads a matrix row by row and drops spacing commands", () => {
    expect(latexToSpeech("\\left( \\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix} \\right)")).toBe("open bracket the matrix, first row 1, 2, second row 3, 4, close bracket");
  });

  // Each of these is from a lesson or question, and was read wrongly before.
  it.each([
    ["\\mathrm{H_2SO_4 + 2NaOH \\rightarrow Na_2SO_4 + 2H_2O}", "H 2 S O 4 plus 2 Na O H gives Na 2 S O 4 plus 2 H 2 O"],
    ["\\mathrm{Cr_{2}O_{7}}^{2-}", "Cr 2 O 7 2 minus"],
    ["\\frac14", "1 over 4"],
    ["₦500,000", "500,000 naira"],
    ["8{,}000 \\times 2", "8,000 times 2"],
    ["Gross\\ Profit = 5", "Gross Profit equals 5"],
    ["T_{pipeline} = 4", "T pipeline equals 4"],
    ["P_{out} = mgh", "P out equals m g h"],
    ["|x - 2| < 1", "the absolute value of x minus 2, is less than 1"],
    ["|\\vec{a}|", "the magnitude of vector a"],
    ["|A \\cup B| = 7", "the size of A union B, equals 7"],
    ["O(|V|^2)", "O of vertical bar V vertical bar, squared"],
    ["P(A|B) = 0.5", "P of A given B, equals 0.5"],
    ["\\{x \\mid x > 2\\}", "the set x such that x is greater than 2"],
    ["\\{\\}", "the empty set"],
    ["3 \\mid 12", "3 divides 12"],
    ["S \\rightarrow aSb \\mid \\varepsilon", "S gives a S b or epsilon"],
    ["P \\to Q", "P implies Q"],
    ["f: A \\to B", "f, A to B"],
    ["24 : 16 = 3 : 2", "24 to 16 equals 3 to 2"],
    ["\\frac{dy}{dx} = 2x", "d y by d x, equals 2 x"],
    ["\\left[x^2\\right]_0^3 = 9", "open bracket x squared close bracket from 0 to 3, equals 9"],
    ["x^2 y \\bigg|_{0}^{3}", "x squared y, from 0 to 3"],
    ["{}^{5}C_{2}", "5 C 2"],
    ["{}^{238}_{92}\\text{U}", "mass number 238, atomic number 92, U"],
    ["4.7\\ \\text{k}\\Omega", "4.7 k ohms"],
    ["v = 20\\ \\text{m/s}", "v equals 20 m per s"],
    ["1.25 \\text{ m}^3/\\text{s}", "1.25 m cubed per s"],
    ["f^{-1}(x) = y''", "f inverse of x, equals y double prime"],
    ["(A \\cap B)^c", "open bracket A intersection B close bracket complement"],
    ["I^{A} I^{O}", "I A I O"],
    ["\\lfloor 7/2 \\rfloor = 3", "the floor of 7 over 2, equals 3"],
    ["\\overrightarrow{OA} = \\begin{pmatrix} 2 \\\\ 3 \\end{pmatrix}", "vector O A equals the column 2, 3"],
    ["\\begin{array}{l} \\texttt{SELECT * FROM a} \\end{array}", "SELECT * FROM a"],
    ["4 \\not\\equiv 8 \\pmod{10}", "4 is not equivalent to 8 mod 10"],
    ["T(n) = 2T(n/2) + O(n)", "T of n, equals 2 T of n over 2, plus O of n"],
    ["192.168.1.45", "192.168.1.45"],
  ])("reads %s from our lessons", (latex, speech) => {
    expect(latexToSpeech(latex)).toBe(speech);
  });

  it("reads an unknown command by name and survives unbalanced braces", () => {
    expect(latexToSpeech("\\widget x")).toBe("widget x");
    expect(() => latexToSpeech("\\frac{a}{")).not.toThrow();
    expect(() => latexToSpeech("x}^{")).not.toThrow();
  });
});
