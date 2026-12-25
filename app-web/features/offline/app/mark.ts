import type { CardAnswer, CardResult } from "@/features/practice/components/question-card-view";
import type { AnswerContext } from "@/features/learning/server/answer-actions";
import { confidenceFeedback, parseConfidence } from "@/lib/domain/confidence/confidence";
import { gradePackQuestion } from "@/lib/domain/offline/grade";
import type { OfflinePack } from "@/lib/domain/offline/types";
import { record } from "../device";

/**
 * Marks an answer with the saved key and keeps it to be sent. Only right or wrong is said: mastery and XP are the
 * server's to work out, when the answer arrives.
 */
export async function markHere(pack: OfflinePack, questionId: string, answer: CardAnswer, context: AnswerContext, session?: string): Promise<CardResult | { error: string }> {
  const question = pack.questions.find((entry) => entry.id === questionId);
  const confidence = parseConfidence(context.confidence);
  if (!question || !confidence.ok) return { error: "This question can't be marked here" };

  const given = answer.optionId ? { opt: answer.optionId } : { value: (answer.value ?? "").trim().slice(0, 200) };
  const grade = gradePackQuestion(question, given);
  await record({
    k: "answer",
    q: question.id,
    ...given,
    src: context.surface === "lesson" ? "lesson" : "practice",
    ...(context.ms === undefined ? {} : { ms: Math.max(0, Math.round(context.ms)) }),
    ...(confidence.value ? { conf: confidence.value } : {}),
    ...(session ? { session } : {}),
  });
  return {
    correct: grade.correct,
    pendingReview: false,
    explanation: grade.explanation,
    correctAnswerLabel: grade.correctAnswerLabel,
    distractorNote: grade.distractorNote,
    confidenceNote: confidenceFeedback(grade.correct, confidence.value) ?? undefined,
  };
}
