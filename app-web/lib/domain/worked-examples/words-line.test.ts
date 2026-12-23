import { describe, expect, it } from "vitest";
import { wordsLine } from "./words-line";

describe("wordsLine", () => {
  it("takes the words out of a line that is only words", () => {
    expect(wordsLine("\\text{They next leave together at 9:00 am}")).toBe("They next leave together at 9:00 am");
    expect(wordsLine(" \\text{Each payment is ₦11,500} ")).toBe("Each payment is ₦11,500");
  });

  it("leaves maths, units and single words to KaTeX", () => {
    for (const line of ["x = 4", "30\\ \\text{m}", "\\text{Angle } C = 38^\\circ", "\\text{cost}", "\\text{a} \\text{b}"]) {
      expect(wordsLine(line)).toBeNull();
    }
  });
});
