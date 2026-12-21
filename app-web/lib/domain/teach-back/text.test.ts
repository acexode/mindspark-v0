import { describe, expect, it } from "vitest";
import { findPhrase, prepare, quoteAppears, stem, tokenise, wordCount } from "./text";

const has = (answer: string, phrase: string) => findPhrase(prepare(answer), prepare(phrase)) >= 0;

describe("normalising and tokenising", () => {
  it("lower-cases, drops apostrophes and keeps maths symbols as tokens", () => {
    expect(tokenise("Don't divide: B²−4AC")).toEqual(["dont", "divide", "|", "b", "^", "2", "-", "4ac"]);
  });

  it("reads spacing around symbols the same way", () => {
    expect(prepare("b^2-4ac")).toEqual(prepare("b ^ 2 - 4ac"));
    expect(prepare("$b^{2} - 4ac$")).toEqual(prepare("b^2 - 4ac"));
  });

  it("keeps decimals whole and reduces LaTeX commands to names", () => {
    expect(tokenise("x = 2.5")).toEqual(["x", "=", "2.5"]);
    expect(tokenise("\\sin \\theta")).toEqual(["sin", "theta"]);
    expect(tokenise("sin θ")).toEqual(["sin", "theta"]);
  });

  it("counts words, not symbols", () => {
    expect(wordCount("3x + 5 = 20, so x is 5.")).toBe(7);
  });
});

describe("stems", () => {
  it("lets word endings agree", () => {
    const forms = ["balance", "balances", "balanced", "balancing"].map(stem);
    expect(new Set(forms).size).toBe(1);
    expect(stem("sides")).toBe(stem("side"));
    expect(stem("process")).toBe(stem("processes"));
  });

  it("leaves short words and numbers alone", () => {
    expect(stem("is")).toBe("is");
    expect(stem("4ac")).toBe("4ac");
  });
});

describe("accepted phrases", () => {
  it("finds a phrase in any case, with different endings", () => {
    expect(has("You must do the SAME thing to Both Sides.", "both sides")).toBe(true);
    expect(has("Keep the equation balanced", "balance")).toBe(true);
    expect(has("light is absorbed by chlorophyll", "chlorophyll")).toBe(true);
  });

  it("needs the words in order and together", () => {
    expect(has("sides on both", "both sides")).toBe(false);
  });

  it("does not count a negated phrase", () => {
    expect(has("The energy is not chlorophyll.", "chlorophyll")).toBe(false);
    expect(has("It doesn't need chlorophyll", "chlorophyll")).toBe(false);
    expect(has("You never divide first", "divide first")).toBe(false);
    expect(has("Without the balance it fails", "balance")).toBe(false);
  });

  it("lets negation end at the clause and after a few words", () => {
    expect(has("It is not sunlight, it is chlorophyll", "chlorophyll")).toBe(true);
    expect(has("Not water. Chlorophyll absorbs the light", "chlorophyll")).toBe(true);
    expect(has("no it is the green pigment called chlorophyll", "chlorophyll")).toBe(true);
  });

  it("counts a later affirmed occurrence after a negated one", () => {
    expect(has("not chlorophyll alone; chlorophyll and light", "chlorophyll")).toBe(true);
  });

  it("reads 'not only X' as affirming X but 'not only one side' as denying it", () => {
    expect(has("not only chlorophyll but also water", "chlorophyll")).toBe(true);
    expect(has("change both, not only one side", "only one side")).toBe(false);
  });
});

describe("quotes", () => {
  const answer = "First I subtract 5 from both sides, so 3x = 15. Then divide by 3.";

  it("accepts a quote that is in the answer, ignoring case and punctuation", () => {
    expect(quoteAppears(answer, "subtract 5 from both sides")).toBe(true);
    expect(quoteAppears(answer, "Subtract 5 from both sides, so 3x = 15")).toBe(true);
  });

  it("rejects a quote the student did not write, or none", () => {
    expect(quoteAppears(answer, "subtract 5 from each side")).toBe(false);
    expect(quoteAppears(answer, "")).toBe(false);
    expect(quoteAppears(answer, undefined)).toBe(false);
  });
});
