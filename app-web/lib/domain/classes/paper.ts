import { seededRng, shuffled } from "@/lib/domain/utme/random";
import type { PaperItem, TestAttempt } from "./types";

/**
 * One student's copy of the test: the same questions as everyone, in an order of their own. The browser is sent places
 * ("q3", "b"), never the bank's question or option ids, so nothing on the page can be looked up elsewhere in Mindspark or
 * compared with a neighbour's.
 */
export interface SourceQuestion {
  id: string;
  options: ReadonlyArray<{ id: string; text: string }>;
  explanation: string;
}

/** "All of the above", "Both A and B": these only make sense where they were written. */
const POINTS_AT_OPTIONS = /\b(?:above|below|all of (?:these|them)|none of (?:these|them))\b|\b[A-D]\s*(?:,|and|or|&)\s*[A-D]\b|\boptions?\s*\(?[A-D]\b/i;
/** An explanation that says "option B" has to find B where the author left it. */
const NAMES_A_LETTER = /\b(?:[Oo]ptions?|[Aa]nswers?|[Cc]hoices?)\s*\(?[A-D]\b/;

export function keepsOptionOrder(q: SourceQuestion): boolean {
  return NAMES_A_LETTER.test(q.explanation) || q.options.some((o) => POINTS_AT_OPTIONS.test(o.text));
}

export function paperFor(questions: readonly SourceQuestion[], seed: string): PaperItem[] {
  const rng = seededRng(seed);
  return shuffled(questions, rng).map((q) => {
    const ids = q.options.map((o) => o.id);
    return { questionId: q.id, options: keepsOptionOrder(q) ? ids : shuffled(ids, rng) };
  });
}

export const placeId = (index: number) => `q${index + 1}`;
export const letterAt = (index: number) => "abcdefgh"[index] ?? "a";

/** What the browser sent, as real ids. Anything that is not on this paper is dropped. */
export function readAnswers(paper: readonly PaperItem[], answers: unknown, flagged: unknown): Pick<TestAttempt, "answers" | "flagged"> {
  const sent = answers && typeof answers === "object" ? (answers as Record<string, unknown>) : {};
  const flags = new Set(Array.isArray(flagged) ? flagged : []);
  const real: Record<string, string> = {};
  const marked: string[] = [];
  paper.forEach((item, i) => {
    const letter = Object.hasOwn(sent, placeId(i)) ? sent[placeId(i)] : undefined;
    const option = item.options.find((_, at) => letterAt(at) === letter);
    if (option) real[item.questionId] = option;
    if (flags.has(placeId(i))) marked.push(item.questionId);
  });
  return { answers: real, flagged: marked };
}

/** Saved answers as places again, to put back on the screen after a reload. */
export function showAnswers({ paper, answers, flagged }: Pick<TestAttempt, "paper" | "answers" | "flagged">): { answers: Record<string, string>; flagged: string[] } {
  const shown: Record<string, string> = {};
  const marked: string[] = [];
  paper.forEach((item, i) => {
    const at = item.options.indexOf(answers[item.questionId] ?? "");
    if (at >= 0) shown[placeId(i)] = letterAt(at);
    if (flagged.includes(item.questionId)) marked.push(placeId(i));
  });
  return { answers: shown, flagged: marked };
}

/** One mark for a right answer, nothing for a wrong one or a blank. `key` is question id -> correct option id. */
export function markPaper(attempt: Pick<TestAttempt, "paper" | "answers">, key: ReadonlyMap<string, string>): Record<string, boolean> {
  const marks: Record<string, boolean> = {};
  for (const { questionId } of attempt.paper) {
    const right = key.get(questionId);
    // A question since taken out of the bank is not held against anyone.
    if (right !== undefined) marks[questionId] = attempt.answers[questionId] === right;
  }
  return marks;
}

export function scoreOf(marks: Record<string, boolean>): { right: number; total: number; percent: number } {
  const all = Object.values(marks);
  const right = all.filter(Boolean).length;
  return { right, total: all.length, percent: all.length ? Math.round((right / all.length) * 100) : 0 };
}
