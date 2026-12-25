import "server-only";
import type { PaperQuestion } from "@/lib/content/paper-question-schema";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { outcome } from "@/lib/domain/igcse/score";
import { recordPaper, recordQuestions } from "@/lib/domain/igcse/state";
import { freshIgcseState, type IgcseState, type PartMarks, type PartTicks } from "@/lib/domain/igcse/types";
import type { StudentProfile } from "@/lib/domain/student/types";
import { applyCourseEvidence } from "@/lib/server/exams/record";
import { questionsById, type IgcseCourse } from "./bank";
import type { IgcsePaperSession } from "./paper-store";

export const igcseStateOf = (profile: Pick<StudentProfile, "igcse">): IgcseState => profile.igcse ?? freshIgcseState();

/** Course evidence for questions that have just been decided: once each, right at 60% of the marks. */
export function applyDecided(profile: StudentProfile, decided: ReadonlyArray<{ question: PaperQuestion; right: boolean }>, today: string, into: EvidenceEvent[]): StudentProfile {
  return decided.reduce((p, { question, right }) => applyCourseEvidence(p, question, right, today, { src: "igcse", into }), profile);
}

/** The questions of a marked paper whose marks can no longer change, and that have not been counted. Adds them to `counted`. */
export function settleQuestions(session: IgcsePaperSession): Array<{ question: PaperQuestion; right: boolean }> {
  const counted = new Set(session.counted);
  const decided = questionsById(session.questionIds).flatMap((question) => {
    const right = counted.has(question.id) ? null : outcome(question, session.marks ?? {}, session.ticks ?? {}, session.finished ?? false);
    return right === null ? [] : [{ question, right }];
  });
  session.counted = [...counted, ...decided.map((d) => d.question.id)];
  return decided;
}

/** The paper's marks as they stand, on the profile. `again`: only the marking moved on. */
export function withPaper(profile: StudentProfile, session: IgcsePaperSession, course: IgcseCourse, today: string, again: boolean): StudentProfile {
  const questions = questionsById(session.questionIds);
  const { marks = {}, ticks = {} } = session;
  const done = { id: session.id, subjectId: session.subjectId, paperId: session.paperId, submittedAt: session.submittedAt!, secondsUsed: session.secondsUsed ?? 0, marks, ticks, finished: session.finished ?? false };
  return { ...profile, igcse: recordPaper(recordQuestions(igcseStateOf(profile), questions, marks, ticks, "paper", today, again), done, questions, course.codes) };
}

export function withPractice(profile: StudentProfile, question: PaperQuestion, marks: PartMarks, ticks: PartTicks, today: string, into: EvidenceEvent[]): StudentProfile {
  const state = recordQuestions(igcseStateOf(profile), [question], marks, ticks, "practice", today);
  delete state.open;
  return applyDecided({ ...profile, igcse: state }, [{ question, right: outcome(question, marks, ticks, true) ?? false }], today, into);
}
