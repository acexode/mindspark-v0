import { paperQuestionSchema, type PaperQuestion } from "@/lib/content/paper-question-schema";

/** A made-up written question of 6 marks: a number (2), a longer number (3) and a reason (1). For tests only. */
export function sampleQuestion(place: string, code: string, over: Partial<PaperQuestion> = {}): PaperQuestion {
  const subtopicId = `sec.igcse-mathematics.${place}`;
  return paperQuestionSchema.parse({
    id: `${subtopicId}.${code}`,
    subtopicId,
    objectiveIds: [`${subtopicId}.o1`],
    calculator: "either",
    difficulty: 2,
    stem: "A rectangle is 3 cm by 4 cm.",
    parts: [
      { label: "a", prompt: "Solve $2x = 24$.", marks: 2, answer: { kind: "number", value: "12", before: "x =" }, working: [{ code: "M", marks: 1, text: "Divide both sides by 2" }, { code: "A", marks: 1, text: "x = 12" }], tests: ["E2.5"] },
      { label: "b", prompt: "Work out the area of a square of side $\\sqrt{20}$ cm.", marks: 3, answer: { kind: "number", value: "20", after: "cm²" }, working: [{ code: "M", marks: 1, text: "Square the side" }, { code: "B", marks: 1, text: "Know that a root squared is the number" }, { code: "A", marks: 1, text: "20 cm²" }], tests: ["E5.2"] },
      { label: "c", prompt: "Give a reason for your answer.", marks: 1, answer: { kind: "written", model: "Because both sides are equal." }, working: [{ code: "B", marks: 1, text: "Says that both sides are equal" }], tests: ["E2.5"] },
    ],
    provenance: { sources: [{ id: "test", title: "Test", type: "authored" }], reviewStatus: "draft", verified: false },
    ...over,
  });
}
