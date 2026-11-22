import { describe, expect, it } from "vitest";
import { extractJson, gradeMaterialAnswer, isGrounded, parseQuestionBatch, toPublicMaterialQuestion } from "./questions";

const section =
  "The cell membrane is a thin barrier made of a phospholipid bilayer. It controls which substances enter and leave the cell. " +
  "Mitochondria release energy from glucose through aerobic respiration.";

const good = {
  question: "What does the cell membrane control?",
  options: ["Which substances enter and leave the cell", "How fast the nucleus divides", "The colour of the cytoplasm", "The number of ribosomes"],
  answer: 0,
  explanation: "The membrane is selective about what crosses it.",
  evidence: "It controls which substances enter and leave the cell.",
};

const fixed = { rng: () => 0, makeId: (() => { let n = 0; return () => `q${++n}`; })() };

describe("extractJson", () => {
  it("finds JSON inside prose and code fences", () => {
    expect(extractJson('Sure! ```json\n{"a":1}\n``` hope that helps')).toEqual({ a: 1 });
    expect(extractJson('[1,2]')).toEqual([1, 2]);
  });
  it("returns null for anything that is not JSON", () => {
    expect(extractJson("no json here")).toBeNull();
    expect(extractJson("{broken")).toBeNull();
  });
});

describe("isGrounded", () => {
  it("accepts a quote that is in the section, even reworded a little", () => {
    expect(isGrounded("It controls which substances enter and leave the cell.", section)).toBe(true);
    expect(isGrounded("controls which substances can enter or leave the cell", section)).toBe(true);
  });
  it("rejects a quote that is not in the section, or too short to check", () => {
    expect(isGrounded("Photosynthesis occurs in the chloroplast of plants", section)).toBe(false);
    expect(isGrounded("cell", section)).toBe(false);
  });
});

describe("parseQuestionBatch", () => {
  it("keeps a valid, grounded question and points the key at the right option after shuffling", () => {
    const { questions, dropped } = parseQuestionBatch(JSON.stringify({ questions: [good] }), section, { rng: () => 0.3, makeId: () => "q1" });
    expect(dropped).toBe(0);
    expect(questions).toHaveLength(1);
    const q = questions[0];
    expect(q.options).toHaveLength(4);
    expect(q.options[q.correctIndex]).toBe(good.options[0]);
  });

  it("accepts the answer as a letter or as the option text", () => {
    const byLetter = parseQuestionBatch(JSON.stringify([{ ...good, answer: "A" }]), section, fixed);
    const byText = parseQuestionBatch(JSON.stringify([{ ...good, answer: good.options[0] }]), section, fixed);
    expect(byLetter.questions[0].options[byLetter.questions[0].correctIndex]).toBe(good.options[0]);
    expect(byText.questions[0].options[byText.questions[0].correctIndex]).toBe(good.options[0]);
  });

  it("drops questions that are malformed, ungrounded, duplicated or have no usable answer", () => {
    const batch = [
      good,
      { ...good, evidence: "Chlorophyll absorbs red and blue light in the leaf" },
      { ...good, options: ["same", "same", "x", "y"] },
      { ...good, answer: 9 },
      { ...good, options: ["only", "three", "options"] },
      { question: "No options at all here" },
    ];
    const { questions, dropped } = parseQuestionBatch(JSON.stringify({ questions: batch }), section, fixed);
    expect(questions).toHaveLength(1);
    expect(dropped).toBe(5);
  });

  it("returns nothing, without throwing, for a reply that is not JSON", () => {
    expect(parseQuestionBatch("I cannot do that.", section)).toEqual({ questions: [], dropped: 0 });
  });
});

describe("grading and what reaches the browser", () => {
  const [question] = parseQuestionBatch(JSON.stringify([good]), section, fixed).questions;

  it("grades by option index and reveals the key only in the result", () => {
    expect(gradeMaterialAnswer(question, question.correctIndex).correct).toBe(true);
    const wrong = gradeMaterialAnswer(question, (question.correctIndex + 1) % 4);
    expect(wrong.correct).toBe(false);
    expect(wrong.correctIndex).toBe(question.correctIndex);
    expect(wrong.evidence).toBe(question.evidence);
  });

  it("strips the answer key and explanation from the public shape", () => {
    const pub = toPublicMaterialQuestion(question) as unknown as Record<string, unknown>;
    expect(pub).not.toHaveProperty("correctIndex");
    expect(pub).not.toHaveProperty("explanation");
    expect(pub).not.toHaveProperty("evidence");
    expect(pub.stem).toBe(question.stem);
  });
});
