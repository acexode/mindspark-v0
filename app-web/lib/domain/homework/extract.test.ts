import { describe, expect, it } from "vitest";
import { cleanExtracted, extractionSchema, parseConfirmed, sessionTitle, splitQuestions } from "./extract";

describe("splitQuestions (no model)", () => {
  it("splits numbered questions, keeping sub-parts and continuation lines with their question", () => {
    const text = "Answer all questions.\n1. Solve $2x + 3 = 13$.\n2) Factorise $x^2 - 9$\n   (a) state your method\nQ3 Expand $(x+1)^2$";
    expect(splitQuestions(text)).toEqual([
      { label: "1", text: "Solve $2x + 3 = 13$." },
      { label: "2", text: "Factorise $x^2 - 9$\n(a) state your method" },
      { label: "3", text: "Expand $(x+1)^2$" },
    ]);
  });

  it("splits paragraphs that each ask something, and keeps anything else whole", () => {
    expect(splitQuestions("What is osmosis?\n\nExplain how a root hair cell takes in water.")).toHaveLength(2);
    expect(splitQuestions("A trader bought 20 bags of rice.\n\nHe sold them at a profit of 15%. Find the selling price.")).toHaveLength(1);
  });

  it("returns nothing for blank text and caps the count", () => {
    expect(splitQuestions("   ")).toEqual([]);
    const many = Array.from({ length: 20 }, (_, i) => `${i + 1}. Question number ${i + 1}`).join("\n");
    expect(splitQuestions(many)).toHaveLength(12);
  });
});

describe("model extraction", () => {
  it("accepts the reply shape and cleans it: trims, drops repeats and scraps, tidies labels", () => {
    const parsed = extractionSchema.parse({
      questions: [
        { label: "1.", text: "  Solve   $x^2 = 9$ " },
        { label: null, text: "Solve $x^2 = 9$" },
        { label: "2", text: "ok" },
        { text: "Name the capital of Nigeria." },
      ],
    });
    expect(cleanExtracted(parsed.questions)).toEqual([{ label: "1", text: "Solve $x^2 = 9$" }, { text: "Name the capital of Nigeria." }]);
  });

  it("refuses a reply that is not the shape asked for", () => {
    expect(extractionSchema.safeParse({ questions: [{ text: 4 }] }).success).toBe(false);
    expect(extractionSchema.safeParse(["Solve x"]).success).toBe(false);
  });
});

describe("confirmed questions from the browser", () => {
  it("checks the shape and the count", () => {
    expect(parseConfirmed([{ text: "Solve $3x = 12$", label: "1" }])).toEqual([{ text: "Solve $3x = 12$", label: "1" }]);
    expect(parseConfirmed([])).toBeNull();
    expect(parseConfirmed("Solve")).toBeNull();
    expect(parseConfirmed([{ text: 5 }])).toBeNull();
    expect(parseConfirmed(Array.from({ length: 13 }, () => ({ text: "Solve x" })))).toBeNull();
  });

  it("titles a session from its first question or its file", () => {
    expect(sessionTitle([{ text: "Solve the simultaneous equations $2x + y = 7$ and $x - y = -1$, showing all your working clearly." }])).toBe(
      "Solve the simultaneous equations 2x + y = 7 and x - y =…",
    );
    expect(sessionTitle([{ text: "x" }], "Week 3 assignment.pdf")).toBe("Week 3 assignment");
    expect(sessionTitle([{ text: "Solve $5x - 7 = 3x + 9$." }, { text: "Find x." }, { text: "Find y." }])).toBe("Solve 5x - 7 = 3x + 9 and 2 more");
  });
});
