import "server-only";
import { getPassage, getQuestionById, getQuestions } from "@/lib/content/loader";
import { toPublicQuestion, type Passage, type Question } from "@/lib/content/schema";
import { getSsceContent } from "@/lib/content/ssce";
import type { QuestionRef } from "@/lib/domain/utme/types";
import { standsAlone, type PublicPaperQuestion } from "@/lib/server/utme/bank";

/** Below this many WAEC/NECO questions, a line also draws on its JAMB questions of the same shape. */
const MIN_SSCE_PER_LINE = 8;
/** A theory question with fewer guide points than this is too thin to mark against. */
const MIN_GUIDE_POINTS = 3;

const isSsceBoard = (q: Question) => q.examMeta.board === "WAEC" || q.examMeta.board === "NECO";

function toRef(q: Question, lineId: string): QuestionRef {
  return { id: q.id, subtopicId: q.subtopicId, lineId, difficulty: q.difficulty, optionCount: q.options?.length ?? 0, passageId: q.passageId };
}

function forEachLine(subjectId: string, visit: (lineId: string, questions: Question[]) => void): void {
  const syllabus = getSsceContent().syllabi.get(subjectId);
  for (const section of syllabus?.sections ?? []) for (const line of section.lines) visit(line.id, line.subtopicIds.flatMap((id) => getQuestions(id)));
}

/** Every objective question usable in an SSCE paper for the subject, tagged with its syllabus line. */
export function objectivePool(subjectId: string): QuestionRef[] {
  const seen = new Set<string>();
  const refs: QuestionRef[] = [];
  forEachLine(subjectId, (lineId, questions) => {
    const mcqs = questions.filter((q) => q.type === "mcq" && q.options?.length === 4 && !seen.has(q.id) && standsAlone(q));
    const ssce = mcqs.filter(isSsceBoard);
    const chosen = ssce.length >= MIN_SSCE_PER_LINE ? ssce : [...ssce, ...mcqs.filter((q) => !isSsceBoard(q))];
    for (const q of chosen) {
      seen.add(q.id);
      refs.push(toRef(q, lineId));
    }
  });
  return refs;
}

/** WAEC/NECO theory questions for the subject, in syllabus order, each with a usable marking guide. */
export function theoryPool(subjectId: string): Question[] {
  const seen = new Set<string>();
  const out: Question[] = [];
  forEachLine(subjectId, (_lineId, questions) => {
    for (const q of questions) {
      if (q.type !== "theory" || !isSsceBoard(q) || seen.has(q.id) || (q.markingGuide?.length ?? 0) < MIN_GUIDE_POINTS) continue;
      seen.add(q.id);
      out.push(q);
    }
  });
  return out;
}

export function lineForQuestion(questionId: string): string | null {
  const q = getQuestionById(questionId);
  return q ? (getSsceContent().lineBySubtopicId.get(q.subtopicId) ?? null) : null;
}

export function lineTitle(lineId: string): string {
  return getSsceContent().lineById.get(lineId)?.line.title ?? lineId;
}

/** Questions as the browser may see them: no answer keys or marking guides, plus the passages they need. */
export function publicSsceQuestions(ids: string[]): { questions: PublicPaperQuestion[]; passages: Record<string, Passage> } {
  const content = getSsceContent();
  const passages: Record<string, Passage> = {};
  const questions = ids.flatMap((id) => {
    const q = getQuestionById(id);
    if (!q) return [];
    if (q.passageId) {
      const passage = getPassage(q.passageId);
      if (passage) passages[passage.id] = passage;
    }
    const lineId = content.lineBySubtopicId.get(q.subtopicId);
    return [{ ...toPublicQuestion(q), lineTitle: lineId ? lineTitle(lineId) : "" }];
  });
  return { questions, passages };
}
