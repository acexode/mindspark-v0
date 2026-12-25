import type { PaperQuestion } from "@/lib/content/paper-question-schema";
import type { IgcseSyllabus } from "@/lib/content/igcse-schema";
import { percentOf } from "./score";
import { recordTotal } from "./state";
import type { IgcseState } from "./types";

/** What a student has done of the syllabus and where marks went, worked out from how each question went last time. */
export interface LineCoverage {
  id: string;
  code: string;
  title: string;
  /** Questions with a part on it: all of them, and those the student has done. */
  questions: number;
  done: number;
  got: number;
  outOf: number;
}
export interface SectionCoverage {
  id: string;
  name: string;
  questions: number;
  done: number;
  got: number;
  outOf: number;
  lines: LineCoverage[];
}

type Written = Pick<PaperQuestion, "id" | "parts" | "difficulty">;

export const sectionOfCode = (syllabus: IgcseSyllabus): Map<string, string> => new Map(syllabus.sections.flatMap((s) => s.lines.map((line) => [line.code, s.id] as const)));

/** The section most of a question's marks are in: where it is practised. */
export function homeSection(question: Written, sections: ReadonlyMap<string, string>): string {
  const marks = new Map<string, number>();
  for (const part of question.parts) {
    const id = sections.get(part.tests[0]!);
    if (id) marks.set(id, (marks.get(id) ?? 0) + part.marks);
  }
  return [...marks].reduce((a, b) => (b[1] > a[1] ? b : a), ["", 0])[0];
}

export function coverage(syllabus: IgcseSyllabus, questions: readonly Written[], state: Pick<IgcseState, "questions">): SectionCoverage[] {
  const sections = sectionOfCode(syllabus);
  const lines = new Map<string, LineCoverage>(syllabus.sections.flatMap((s) => s.lines.map((line) => [line.code, { id: line.id, code: line.code, title: line.title, questions: 0, done: 0, got: 0, outOf: 0 }] as const)));
  const totals = new Map(syllabus.sections.map((s) => [s.id, { questions: 0, done: 0, got: 0, outOf: 0 }]));
  for (const question of questions) {
    const record = state.questions[question.id];
    const home = totals.get(homeSection(question, sections));
    if (home) {
      home.questions++;
      if (record) home.done++;
    }
    for (const code of new Set(question.parts.flatMap((p) => p.tests))) {
      const line = lines.get(code);
      if (!line) continue;
      line.questions++;
      if (record) line.done++;
    }
    if (!record) continue;
    for (const part of question.parts) {
      const [got, outOf] = record.parts[part.label] ?? [0, 0];
      const total = totals.get(sections.get(part.tests[0]!) ?? "");
      if (total) {
        total.got += got;
        total.outOf += outOf;
      }
      // A part that tests two sections tells us about both.
      for (const code of part.tests) {
        const line = lines.get(code);
        if (!line) continue;
        line.got += got;
        line.outOf += outOf;
      }
    }
  }
  return syllabus.sections.map((s) => ({ id: s.id, name: s.name, ...totals.get(s.id)!, lines: s.lines.map((line) => lines.get(line.code)!) }));
}

/** The next question to practise: one never done, easier ones first; then the one that went worst, longest ago. */
export function nextQuestion(questions: readonly Written[], state: Pick<IgcseState, "questions">, not?: string): string | null {
  const marks = (q: Written) => q.parts.reduce((n, part) => n + part.marks, 0);
  const choice = questions.filter((q) => q.id !== not);
  const fresh = choice.filter((q) => !state.questions[q.id]).sort((a, b) => a.difficulty - b.difficulty || marks(a) - marks(b));
  if (fresh.length > 0) return fresh[0]!.id;
  const share = (q: Written) => {
    const { got, outOf } = recordTotal(state.questions[q.id]!);
    return percentOf(got, outOf);
  };
  const again = [...choice].sort((a, b) => share(a) - share(b) || state.questions[a.id]!.on.localeCompare(state.questions[b.id]!.on));
  return again[0]?.id ?? questions[0]?.id ?? null;
}
