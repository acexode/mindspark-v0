import type { SubjectTally } from "./types";

export interface PaperSection {
  subjectId: string;
  questionIds: string[];
}

export interface PaperScore {
  perSubject: Record<string, SubjectTally & { score: number }>;
  /** Sum of subject scores, each out of 100. */
  total: number;
  answered: number;
  questions: number;
}

/** JAMB scales raw marks in a way it does not publish; we report correct ÷ questions × 100 per subject. */
export function subjectScore(t: SubjectTally): number {
  return t.total === 0 ? 0 : Math.round((t.correct / t.total) * 100);
}

/** Wrong and skipped answers both score 0. Nothing is deducted. */
export function scorePaper(sections: PaperSection[], correct: ReadonlySet<string>, answered: ReadonlySet<string>): PaperScore {
  const perSubject: PaperScore["perSubject"] = {};
  let total = 0;
  let answeredCount = 0;
  let questions = 0;
  for (const section of sections) {
    const tally = { correct: section.questionIds.filter((id) => correct.has(id)).length, total: section.questionIds.length };
    const score = subjectScore(tally);
    perSubject[section.subjectId] = { ...tally, score };
    total += score;
    answeredCount += section.questionIds.filter((id) => answered.has(id)).length;
    questions += section.questionIds.length;
  }
  return { perSubject, total, answered: answeredCount, questions };
}

/** Exam time pro-rated for a shorter paper: 120 minutes for 180 questions. */
export function minutesFor(questionCount: number, fullMinutes = 120, fullQuestions = 180): number {
  return Math.max(5, Math.round((questionCount / fullQuestions) * fullMinutes));
}
