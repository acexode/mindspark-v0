import { describe, expect, it } from "vitest";
import { hasBareLatex } from "./validate";

describe("hasBareLatex", () => {
  it("accepts LaTeX inside any maths marker MathText renders", () => {
    expect(hasBareLatex("So $2^{-3} = \\frac{1}{8}$.")).toBe(false);
    expect(hasBareLatex("$$\\sqrt{48}$$")).toBe(false);
    expect(hasBareLatex("The rate is \\(16/320 \\times 100\\).")).toBe(false);
    expect(hasBareLatex("\\[a^2 + b^2\\]")).toBe(false);
  });

  it("ignores backslashes in code", () => {
    expect(hasBareLatex('Run `printf("A\\n")` twice.')).toBe(false);
    expect(hasBareLatex('```c\nprintf("B\\n");\n```')).toBe(false);
  });

  it("flags commands and escaped braces outside maths", () => {
    expect(hasBareLatex("\\frac{3}{4}")).toBe(true);
    expect(hasBareLatex("20 \\times 7 = 140")).toBe(true);
    expect(hasBareLatex("the roster \\{a, e, i\\}")).toBe(true);
  });

  it("accepts plain text", () => {
    expect(hasBareLatex("A → B and 3 × 2.6 = 7.8 GB")).toBe(false);
  });
});
