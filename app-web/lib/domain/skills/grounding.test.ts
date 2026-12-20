import { describe, expect, it } from "vitest";
import { isGrounded, normaliseForMatch, wordCount } from "./grounding";

describe("skill grounding", () => {
  const lesson = ["The y terms are +y and \u2212y, which are opposites, so adding will remove y.", "It is called the **discriminant**."];

  it("matches a quote despite markdown, dashes and case", () => {
    expect(isGrounded("the y terms are +y and -y", lesson)).toBe(true);
    expect(isGrounded("Called the discriminant", lesson)).toBe(true);
  });

  it("rejects a quote that is not in the lesson", () => {
    expect(isGrounded("the discriminant is always positive", lesson)).toBe(false);
  });

  it("rejects quotes too short to mean anything", () => {
    expect(isGrounded("y", lesson)).toBe(false);
  });

  it("ignores the $ and backslashes around maths", () => {
    expect(normaliseForMatch("$\\alpha\\beta = \\frac{c}{a}$")).toBe("alphabeta = frac{c}{a}");
  });

  it("counts a maths span as one word", () => {
    expect(wordCount("Sum of roots is $-\\frac{b}{a}$ always")).toBe(6);
  });
});
