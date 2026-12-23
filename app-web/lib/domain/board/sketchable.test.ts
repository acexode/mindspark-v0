import { describe, expect, it } from "vitest";
import { sketchHelps } from "./sketchable";

const helps = (stem: string) => sketchHelps({ stem });

describe("which questions offer a sketch", () => {
  it("offers one where there is a shape, a figure or something to work out", () => {
    for (const stem of [
      "The bearing of P from Q is 060°. Find the bearing of Q from P.",
      "Solve $3x + 5 = 20$.",
      "Evaluate ∫ (x² + 1) dx",
      "A car travels 60 km in 2 hours. What is its average speed?",
      "Which demand curve shows perfectly elastic demand?",
      "Two resistors are joined in series.",
    ])
      expect(helps(stem), stem).toBe(true);
    expect(sketchHelps({ stem: "What does this show?", media: { src: "x.svg" } })).toBe(true);
  });

  it("offers none on vocabulary, recall, dates, clock times or numbered lists", () => {
    for (const stem of [
      "Choose the option nearest in meaning to the word in capitals: She was ELATED.",
      "The female Anopheles mosquito is the vector of",
      "Nigeria became independent in 1960 and a republic in 1963. Who was the first president?",
      "The bus leaves at 7:30 am and arrives at 9:15 am. Which tense is used?",
      "Put these in order: 1 Introduction. 2 Body. 3 Conclusion.",
      "He does not know how to solve the problem ____.",
      "What did the characters learn in chapters 3 and 4?",
    ])
      expect(helps(stem), stem).toBe(false);
  });

  it("offers none about a passage, where the work is reading", () => {
    expect(sketchHelps({ stem: "Draw a graph of $y = 2x$", passageId: "p1" })).toBe(false);
  });
});
