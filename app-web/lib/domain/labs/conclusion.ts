import type { LabConclusion } from "@/lib/content/lab-schema";
import { cleanAwarded } from "@/lib/domain/ssce/theory";

/** A written conclusion shorter than this is not an answer yet; its guide stays on the server. */
export const MIN_CONCLUSION_CHARS = 12;
export const MAX_CONCLUSION_CHARS = 2000;

export interface ConclusionAnswer {
  /** The chosen option id for a multiple-choice question, or the written answer. */
  answer: string;
  /** Guide points ticked, for a written answer. */
  awarded?: number[];
}

export interface ConclusionMark {
  id: string;
  marks: number;
  outOf: number;
}

/** Why a written answer cannot be marked yet, or null when it can. */
export function writtenAnswerProblem(text: string): string | null {
  const t = text.trim();
  if (t.length < MIN_CONCLUSION_CHARS) return "Write a sentence or two first. The marking guide opens once you have.";
  if (t.length > MAX_CONCLUSION_CHARS) return `Keep each answer under ${MAX_CONCLUSION_CHARS} characters.`;
  return null;
}

/**
 * Marks every conclusion question: a multiple-choice one by its answer key (1 mark), a written one by the guide
 * points ticked (1 mark each), as WAEC/NECO theory is marked. A missing or unmarkable answer scores 0.
 */
export function markConclusions(questions: readonly LabConclusion[], answers: Readonly<Record<string, ConclusionAnswer | undefined>>): ConclusionMark[] {
  return questions.map((q) => {
    const given = answers[q.id];
    if (q.kind === "mcq") return { id: q.id, marks: given?.answer === q.correctOptionId ? 1 : 0, outOf: 1 };
    const outOf = q.guide.length;
    if (!given || writtenAnswerProblem(given.answer)) return { id: q.id, marks: 0, outOf };
    return { id: q.id, marks: cleanAwarded(given.awarded ?? [], outOf).length, outOf };
  });
}

export function conclusionTotal(marks: readonly ConclusionMark[]): { marks: number; outOf: number } {
  return marks.reduce((t, m) => ({ marks: t.marks + m.marks, outOf: t.outOf + m.outOf }), { marks: 0, outOf: 0 });
}
