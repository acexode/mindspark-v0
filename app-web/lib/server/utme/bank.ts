import "server-only";
import { getPassage, getQuestionById, getQuestions } from "@/lib/content/loader";
import { toPublicQuestion, type Passage, type PublicQuestion, type Question } from "@/lib/content/schema";
import { getUtmeContent, utmeSubject } from "@/lib/content/utme";
import { lineWeights } from "@/lib/domain/utme/blueprint";
import type { PredictionLine } from "@/lib/domain/utme/prediction";
import type { QuestionRef } from "@/lib/domain/utme/types";

/** Below this many JAMB-style questions, a line also draws on WAEC/NECO questions of the same shape. */
const MIN_JAMB_PER_LINE = 8;

function toRef(q: Question, lineId: string): QuestionRef {
  return { id: q.id, subtopicId: q.subtopicId, lineId, difficulty: q.difficulty, optionCount: q.options?.length ?? 0, passageId: q.passageId };
}

const MENTIONS_SOURCE = /\b(the|this) (passage|extract|excerpt|poem)\b|\b(in|from|using) the (diagram|figure|table)\b|\bthe (diagram|figure|table) (above|below|shown)/i;
/** A stem this short cannot be quoting its own extract. */
const INLINE_SOURCE_MIN = 220;

/** Refers to a passage or diagram it doesn't carry: unanswerable in a mock. Stems that quote their extract are kept. */
export function standsAlone(q: Question): boolean {
  return Boolean(q.passageId) || q.stem.length >= INLINE_SOURCE_MIN || !MENTIONS_SOURCE.test(q.stem);
}

/** Every UTME-usable question in a subject, tagged with its syllabus line. */
export function subjectPool(subjectId: string): QuestionRef[] {
  const content = getUtmeContent();
  const syllabus = content.syllabi.get(subjectId);
  if (!syllabus) return [];
  const seen = new Set<string>();
  const refs: QuestionRef[] = [];

  for (const section of syllabus.sections) {
    for (const line of section.lines) {
      const mcqs = line.subtopicIds.flatMap((id) => getQuestions(id)).filter((q) => q.type === "mcq" && !seen.has(q.id) && standsAlone(q));
      const jamb = mcqs.filter((q) => q.examMeta.board === "JAMB");
      const chosen = jamb.length >= MIN_JAMB_PER_LINE ? jamb : mcqs;
      for (const q of chosen) {
        seen.add(q.id);
        refs.push(toRef(q, line.id));
      }
    }
  }

  // Set-novel questions join their line only once a person has checked the pack against the book.
  const novel = content.novel;
  if (novel?.checkedAgainstBook && content.lineById.get(novel.lineId)?.subjectId === subjectId) {
    for (const q of getQuestions(novel.questionSubtopicId)) {
      if (q.type === "mcq" && !seen.has(q.id)) refs.push(toRef(q, novel.lineId));
    }
  }
  return refs;
}

export function poolByLine(subjectIds: string[]): Record<string, QuestionRef[]> {
  const out: Record<string, QuestionRef[]> = {};
  for (const id of subjectIds) for (const q of subjectPool(id)) (out[q.lineId] ??= []).push(q);
  return out;
}

export function predictionLines(subjectIds: string[]): PredictionLine[] {
  const content = getUtmeContent();
  return subjectIds.flatMap((subjectId) => {
    const subject = utmeSubject(subjectId, content);
    const syllabus = content.syllabi.get(subjectId);
    if (!subject || !syllabus) return [];
    const weights = lineWeights(subject, syllabus);
    return syllabus.sections.flatMap((s) => s.lines.map((l) => ({ lineId: l.id, subjectId, title: l.title, weight: weights[l.id] ?? 1 })));
  });
}

/** The syllabus line a question counts toward, for evidence. */
export function lineForQuestion(questionId: string): string | null {
  const q = getQuestionById(questionId);
  return q ? (getUtmeContent().lineBySubtopicId.get(q.subtopicId) ?? null) : null;
}

export interface PublicPaperQuestion extends PublicQuestion {
  lineTitle: string;
}

/** Questions as the exam screen may see them: no answer keys, plus the passages they need. */
export function publicQuestions(ids: string[]): { questions: PublicPaperQuestion[]; passages: Record<string, Passage> } {
  const content = getUtmeContent();
  const passages: Record<string, Passage> = {};
  const questions = ids.flatMap((id) => {
    const q = getQuestionById(id);
    if (!q) return [];
    if (q.passageId) {
      const passage = getPassage(q.passageId);
      if (passage) passages[passage.id] = passage;
    }
    const lineId = content.lineBySubtopicId.get(q.subtopicId);
    return [{ ...toPublicQuestion(q), lineTitle: lineId ? (content.lineById.get(lineId)?.line.title ?? "") : "" }];
  });
  return { questions, passages };
}
