import { describe, expect, it } from "vitest";
import { guessTitle, planSections, prepareText } from "./sections";

describe("prepareText", () => {
  it("normalises line endings and collapses runs of blank space", () => {
    expect(prepareText("a  b\r\n\r\n\r\n\r\nc\t d\u0000")).toBe("a b\n\nc d");
  });
});

describe("planSections", () => {
  const paragraph = (n: number) => `Paragraph ${n}. ` + "word ".repeat(60).trim();

  it("keeps a short document as one section", () => {
    const plan = planSections("One short paragraph about cells.", 500, 5000);
    expect(plan).toEqual({ sections: ["One short paragraph about cells."], truncated: false, usedChars: 32, totalChars: 32 });
  });

  it("packs paragraphs into sections no longer than the limit", () => {
    const text = Array.from({ length: 10 }, (_, i) => paragraph(i)).join("\n\n");
    const plan = planSections(text, 800, 100_000);
    expect(plan.sections.length).toBeGreaterThan(1);
    for (const section of plan.sections) expect(section.length).toBeLessThanOrEqual(800);
    expect(plan.sections.join("\n\n")).toContain("Paragraph 9.");
    expect(plan.truncated).toBe(false);
  });

  it("splits one enormous paragraph rather than overflowing", () => {
    const text = "Sentence one is here. ".repeat(200);
    const plan = planSections(text, 500, 100_000);
    for (const section of plan.sections) expect(section.length).toBeLessThanOrEqual(500);
    expect(plan.sections.length).toBeGreaterThan(5);
  });

  it("reads only up to the run limit and says it left text out", () => {
    const text = Array.from({ length: 40 }, (_, i) => paragraph(i)).join("\n\n");
    const plan = planSections(text, 800, 3000);
    expect(plan.truncated).toBe(true);
    expect(plan.usedChars).toBeLessThanOrEqual(3000);
    expect(plan.totalChars).toBeGreaterThan(3000);
    expect(plan.sections.join("")).not.toContain("Paragraph 39.");
  });
});

describe("guessTitle", () => {
  it("uses a heading or first line, trimmed", () => {
    expect(guessTitle("# Cell Biology\n\nCells are...", "Untitled")).toBe("Cell Biology");
  });
  it("falls back when there is nothing usable", () => {
    expect(guessTitle("  \n ", "Untitled")).toBe("Untitled");
  });
  it("shortens a very long first line", () => {
    expect(guessTitle("x".repeat(200), "Untitled").length).toBeLessThanOrEqual(70);
  });
});
