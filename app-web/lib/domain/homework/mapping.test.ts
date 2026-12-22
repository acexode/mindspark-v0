import { describe, expect, it } from "vitest";
import { decideMapping, mapPrompt, mapSchema, mathsFeatures, rankSubtopics, settlePick, type RankedSubtopic, type SubtopicEntry } from "./mapping";

const entry = (id: string, name: string, topicName: string, objectives: string[] = [], subjectName = "Mathematics"): SubtopicEntry => ({ id, name, topicName, subjectName, objectives });

const ENTRIES: SubtopicEntry[] = [
  entry("sec.mathematics.algebra.linear-equations", "Linear Equations", "Algebra", ["Solve linear equations in one unknown"]),
  entry("sec.mathematics.algebra.simultaneous-equations", "Simultaneous Equations", "Algebra", ["Solve two linear equations by elimination and substitution"]),
  entry("sec.mathematics.algebra.quadratic-equations", "Quadratic Equations", "Algebra", ["Solve quadratic equations by factorisation and formula"]),
  entry("sec.mathematics.number.percentages", "Percentages", "Number and Numeration", ["Calculate profit and loss as a percentage"]),
  entry("sec.biology.cells.cell-structure", "Cell Structure", "The Cell", ["Name the organelles of the cell and their functions"], "Biology"),
  entry("sec.biology.nutrition.photosynthesis", "Photosynthesis", "Nutrition in Plants", ["Explain how light energy is used to make glucose"], "Biology"),
];

describe("mathsFeatures", () => {
  it("names the shape of the maths", () => {
    expect(mathsFeatures("$2x + y = 7$ and $x - y = -1$")).toContain("simultaneous equations");
    expect(mathsFeatures("$x^2 - 5x + 6 = 0$")).toContain("quadratic equations");
    expect(mathsFeatures("$3x - 4 = 11$")).toEqual(["linear equations"]);
    expect(mathsFeatures("Find 15% of ₦8,000")).toContain("percentages");
  });
});

describe("rankSubtopics", () => {
  it("finds a bare equation's subtopic from its shape", () => {
    expect(rankSubtopics("Solve $2x + y = 7$ and $x - y = -1$", ENTRIES)[0]?.id).toBe("sec.mathematics.algebra.simultaneous-equations");
    expect(rankSubtopics("Solve $x^2 - 5x + 6 = 0$", ENTRIES)[0]?.id).toBe("sec.mathematics.algebra.quadratic-equations");
    expect(rankSubtopics("Solve $3x - 4 = 11$", ENTRIES)[0]?.id).toBe("sec.mathematics.algebra.linear-equations");
  });

  it("finds worded questions by their words", () => {
    expect(rankSubtopics("A trader sells a radio at a profit. Find the percentage profit.", ENTRIES)[0]?.id).toBe("sec.mathematics.number.percentages");
    expect(rankSubtopics("Which organelle of the cell is the site of respiration?", ENTRIES)[0]?.id).toBe("sec.biology.cells.cell-structure");
    expect(rankSubtopics("Explain why plants need light to make glucose.", ENTRIES)[0]?.id).toBe("sec.biology.nutrition.photosynthesis");
  });

  it("returns nothing when nothing fits", () => {
    expect(rankSubtopics("Write a letter to your friend about your holiday.", ENTRIES)).toEqual([]);
  });
});

describe("decideMapping", () => {
  const ranked = [
    { id: "a", score: 9 },
    { id: "b", score: 5 },
    { id: "c", score: 2 },
  ];

  it("takes the model's pick only from the candidates", () => {
    expect(decideMapping(ranked, "b")).toEqual({ subtopicId: "b", by: "model", alternatives: ["a", "c"] });
    // An id it was not given is ignored; the clear word match stands.
    expect(decideMapping(ranked, "sec.made.up.id")).toMatchObject({ subtopicId: "a", by: "match" });
  });

  it("with no model, shows the best word match; when the model says none fits, only a clear one", () => {
    expect(decideMapping([{ id: "a", score: 4 }, { id: "b", score: 3.9 }], undefined)).toMatchObject({ subtopicId: "a", by: "match" });
    expect(decideMapping([{ id: "a", score: 4 }, { id: "b", score: 3.9 }], null)).toBeNull();
    expect(decideMapping([{ id: "a", score: 1 }], undefined)).toBeNull();
    expect(decideMapping([], undefined)).toBeNull();
  });

  it("asks the model with each question's candidates, and reads its reply", () => {
    const prompt = mapPrompt([{ candidates: ENTRIES.slice(0, 2) }]);
    expect(prompt).toContain("<question-1>");
    expect(prompt).toContain("sec.mathematics.algebra.simultaneous-equations: Simultaneous Equations (Mathematics, Algebra)");
    expect(mapSchema.safeParse({ picks: [{ question: 1, subtopic: null }] }).success).toBe(true);
  });
});

describe("settlePick", () => {
  const named = (...rows: Array<[string, number]>) => rows.map(([id, score]) => ({ id, score }) as RankedSubtopic);
  it("lets a clearly better topic name overrule a candidate found by misleading words", () => {
    expect(settlePick("walls", named(["trigonometric-ratios", 22], ["walls", 3]))).toBe("trigonometric-ratios");
    expect(settlePick(null, named(["trigonometric-ratios", 22]))).toBe("trigonometric-ratios");
  });
  it("keeps the pick when the name is close to it, weak, or missing", () => {
    expect(settlePick("respiration", named(["breathing", 14], ["respiration", 12]))).toBe("respiration");
    expect(settlePick("respiration", named(["breathing", 5]))).toBe("respiration");
    expect(settlePick("respiration", [])).toBe("respiration");
    expect(settlePick(null, [])).toBeNull();
  });
});
