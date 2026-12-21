import { getQuestionById } from "@/lib/content/loader";
import type { AnalysisInput } from "@/lib/domain/exam-analytics/types";
import type { MasteryMap } from "@/lib/domain/mastery/mastery";
import type { MockSessionOf } from "./mock-store";

/** Every subtopic a paper's questions come from. */
export function paperSubtopics(session: Pick<MockSessionOf<string>, "sections">): Set<string> {
  const out = new Set<string>();
  for (const q of session.sections.flatMap((s) => s.questionIds)) {
    const subtopicId = getQuestionById(q)?.subtopicId;
    if (subtopicId) out.add(subtopicId);
  }
  return out;
}

export interface CoachSectionMeta {
  name: string;
  /** Marks one question is worth in the score the student sees. */
  weight: number;
}

/**
 * The coach's view of a finished session. Mastery is the snapshot taken when the paper was marked; sessions
 * from before the snapshot existed fall back to the student's mastery now.
 */
export function coachInput(session: MockSessionOf<string>, meta: (subjectId: string, questions: number) => CoachSectionMeta, mastery: MasteryMap): AnalysisInput | null {
  if (!session.submittedAt || !session.marks) return null;
  const questions: AnalysisInput["questions"] = {};
  for (const q of session.sections.flatMap((s) => s.questionIds)) {
    const question = getQuestionById(q);
    if (!question) continue;
    const score = session.masteryBefore ? session.masteryBefore[question.subtopicId] : mastery[question.subtopicId]?.evidenceCount ? mastery[question.subtopicId].score : undefined;
    questions[q] = { subtopicId: question.subtopicId, correctOptionId: question.correctOptionId, mastery: score, optionCount: question.options?.length };
  }
  return {
    startedAt: session.startedAt,
    deadline: session.deadline,
    submittedAt: session.submittedAt,
    sections: session.sections.map((s) => ({ subjectId: s.subjectId, questionIds: s.questionIds, ...meta(s.subjectId, s.questionIds.length) })),
    questions,
    answers: session.answers,
    marks: session.marks,
    events: session.events,
  };
}
