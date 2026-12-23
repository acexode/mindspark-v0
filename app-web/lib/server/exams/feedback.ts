import "server-only";
import { constructionFor } from "@/lib/content/constructions";
import { experimentFor } from "@/lib/content/labs";
import { misconceptionNote, type MisconceptionNote } from "@/lib/content/misconception-note";
import type { Question } from "@/lib/content/schema";
import type { GradeResult } from "@/lib/domain/assessment/grading";
import { confidenceFeedback, type Confidence } from "@/lib/domain/confidence/confidence";

/** What an untimed exam-prep practice answer (UTME or WAEC/NECO) sends back once it has been graded. */
export interface ExamPracticeFeedback {
  correct: boolean;
  correctOptionId: string;
  explanation: string;
  distractorNote?: string;
  /** One short line when the student's rating changed what the answer means. */
  confidenceNote?: { tone: "guess" | "surprise"; text: string };
  /** The mistake behind the chosen wrong option, when the question maps it. Only ever sent after grading. */
  misconception?: MisconceptionNote;
  /** A virtual practical about this question's experiment: "Try this experiment". */
  experiment?: { title: string; href: string };
  /** The Board's task for a question about a construction: "Construct it yourself". */
  construction?: { title: string; href: string };
}

export function examPracticeFeedback(
  question: Question,
  correctOptionId: string,
  optionId: string,
  grade: GradeResult,
  confidence: Confidence | undefined,
): ExamPracticeFeedback {
  return {
    correct: grade.correct,
    correctOptionId,
    explanation: grade.explanation,
    distractorNote: grade.distractorNote,
    confidenceNote: confidenceFeedback(grade.correct, confidence) ?? undefined,
    misconception: misconceptionNote(question, optionId, grade.correct) ?? undefined,
    experiment: experimentFor(question),
    construction: constructionFor(question),
  };
}
