import type { PaperPart, PaperQuestion } from "@/lib/content/paper-question-schema";
import { toPublicAnswer } from "@/lib/content/paper-question-schema";
import { markAnswer, marksFor, tickable } from "./marking";
import { boxesOf, MAX_TYPED } from "./typed";
import type { PartMark, PartMarks, PartTicks, SectionTally, Tally } from "./types";

type Question = Pick<PaperQuestion, "id" | "parts">;

/** A question counts as right in the course once it earns this share of its marks, as WAEC/NECO theory does. */
export const PASS_SHARE = 0.6;

export const partKey = (questionId: string, label: string): string => `${questionId}/${label}`;
/** One answer box: answers are saved as one flat list of these. */
export const boxKey = (questionId: string, label: string, box: number): string => `${partKey(questionId, label)}/${box}`;

export function boxKeys(question: Question): string[] {
  return question.parts.flatMap((part) => Array.from({ length: boxesOf(toPublicAnswer(part.answer)) }, (_, i) => boxKey(question.id, part.label, i)));
}

export const typedFor = (questionId: string, part: Pick<PaperPart, "label" | "answer">, answers: Readonly<Record<string, string>>): string[] =>
  Array.from({ length: boxesOf(toPublicAnswer(part.answer)) }, (_, i) => answers[boxKey(questionId, part.label, i)] ?? "");

/** Only boxes that are on these questions, and nothing longer than an answer. Whatever the browser sent. */
export function cleanAnswers(questions: readonly Question[], raw: unknown): Record<string, string> {
  const known = new Set(questions.flatMap(boxKeys));
  const entries = raw && typeof raw === "object" ? Object.entries(raw) : [];
  return Object.fromEntries(entries.filter((e): e is [string, string] => known.has(e[0]) && typeof e[1] === "string" && e[1].trim() !== "").map(([k, v]) => [k, v.slice(0, MAX_TYPED)]));
}

export function markPart(questionId: string, part: PaperPart, answers: Readonly<Record<string, string>>): PartMark {
  const { verdict, note } = markAnswer(part.answer, typedFor(questionId, part, answers));
  return { verdict, marks: marksFor(part, verdict), ...(note && { note }) };
}

export function markQuestion(question: Question, answers: Readonly<Record<string, string>>): PartMarks {
  return Object.fromEntries(question.parts.map((part) => [partKey(question.id, part.label), markPart(question.id, part, answers)]));
}

/** Ticks for lines the student may tick, and no others. */
export function cleanTicks(question: Question, marks: PartMarks, raw: unknown): PartTicks {
  const given = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return Object.fromEntries(
    question.parts.flatMap((part) => {
      const key = partKey(question.id, part.label);
      const ticks = given[key];
      const allowed = tickable(part, marks[key]?.verdict ?? "blank").filter((i) => Array.isArray(ticks) && ticks.includes(i));
      return allowed.length > 0 ? [[key, allowed]] : [];
    }),
  );
}

export function partTally(questionId: string, part: PaperPart, marks: PartMarks, ticks: PartTicks): Tally {
  const key = partKey(questionId, part.label);
  const mark = marks[key] ?? { verdict: "blank" as const, marks: 0 };
  const allowed = new Set(tickable(part, mark.verdict));
  const ticked = (ticks[key] ?? []).filter((i) => allowed.has(i)).reduce((n, i) => n + part.working[i]!.marks, 0);
  return { computer: mark.marks, ticked, outOf: part.marks, waiting: mark.verdict === "unreadable" ? part.marks : 0 };
}

const NOTHING: Tally = { computer: 0, ticked: 0, outOf: 0, waiting: 0 };
const plus = (a: Tally, b: Tally): Tally => ({ computer: a.computer + b.computer, ticked: a.ticked + b.ticked, outOf: a.outOf + b.outOf, waiting: a.waiting + b.waiting });

export const tallyOf = (questions: readonly Question[], marks: PartMarks, ticks: PartTicks): Tally =>
  questions.flatMap((q) => q.parts.map((part) => partTally(q.id, part, marks, ticks))).reduce(plus, NOTHING);

export const earned = (tally: Pick<Tally, "computer" | "ticked">): number => tally.computer + tally.ticked;
export const percentOf = (got: number, outOf: number): number => (outOf === 0 ? 0 : Math.round((got / outOf) * 100));

/** Marks by syllabus section, in syllabus order. A part belongs to the first section it tests. */
export function sectionTallies(questions: readonly Question[], marks: PartMarks, ticks: PartTicks, sectionOfCode: ReadonlyMap<string, string>): SectionTally[] {
  const bySection = new Map<string, Tally>([...new Set(sectionOfCode.values())].map((id) => [id, NOTHING]));
  for (const question of questions) {
    for (const part of question.parts) {
      const id = sectionOfCode.get(part.tests[0]!);
      if (id) bySection.set(id, plus(bySection.get(id)!, partTally(question.id, part, marks, ticks)));
    }
  }
  return [...bySection].filter(([, tally]) => tally.outOf > 0).map(([sectionId, tally]) => ({ sectionId, ...tally }));
}

/**
 * Whether a question counts as right or wrong in the course, or null while the student's own ticks (or an answer we could
 * not read) could still decide it. `finished`: they have said the marking is done, so it stands as it is.
 */
export function outcome(question: Question, marks: PartMarks, ticks: PartTicks, finished: boolean): boolean | null {
  const now = tallyOf([question], marks, ticks);
  if (earned(now) >= PASS_SHARE * now.outOf) return true;
  if (finished) return false;
  const everyTick = Object.fromEntries(question.parts.map((part) => [partKey(question.id, part.label), part.working.map((_, i) => i)]));
  const most = tallyOf([question], marks, everyTick);
  return earned(most) + most.waiting < PASS_SHARE * most.outOf ? false : null;
}

/** The parts nobody but the student can finish: ticks to give, or an answer to type again. */
export const hasOwnMarking = (question: Question, marks: PartMarks): boolean => question.parts.some((part) => tickable(part, marks[partKey(question.id, part.label)]?.verdict ?? "blank").length > 0);
