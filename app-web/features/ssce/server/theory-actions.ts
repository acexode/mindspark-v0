"use server";

import { getQuestionById, getSubject } from "@/lib/content/loader";
import type { AiMarking } from "@/lib/domain/ssce/ai-marking";
import { cleanAwarded, MAX_ANSWER_CHARS, theoryScore } from "@/lib/domain/ssce/theory";
import { markTheoryAnswer } from "@/lib/server/ai/theory-marking";
import { limitLine } from "@/lib/domain/ai-usage/wording";
import { updateProfile } from "@/lib/server/profile/store";
import { ssceAccess } from "@/lib/server/ssce/access";
import { applyTheoryAttempt } from "@/lib/server/ssce/record";
import { logEvidence } from "@/lib/server/evidence/store";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { todayIso } from "@/lib/server/utme/service";

/** Fewer characters than this is not an attempt; the guide stays hidden. */
const MIN_ANSWER_CHARS = 20;

export interface TheoryKey {
  guide: string[];
  modelAnswer: string;
}

type Result<T> = { ok: true } & T | { ok: false; message: string };

function theoryQuestion(questionId: string) {
  const q = getQuestionById(questionId);
  return q && q.type === "theory" && q.markingGuide?.length && (q.examMeta.board === "WAEC" || q.examMeta.board === "NECO") ? q : null;
}

function checkAnswer(answer: string): string | null {
  const text = answer.trim();
  if (text.length < MIN_ANSWER_CHARS) return "Write your answer first. The marking guide opens once you have.";
  if (text.length > MAX_ANSWER_CHARS) return `Keep your answer under ${MAX_ANSWER_CHARS} characters.`;
  return null;
}

/** Releases the marking guide and model answer, only once the student has written an answer. */
export async function revealTheoryKey(questionId: string, answer: string): Promise<Result<{ key: TheoryKey }>> {
  const access = await ssceAccess();
  if (!access.ok) return { ok: false, message: access.message };
  const q = theoryQuestion(questionId);
  if (!q) return { ok: false, message: "Question not found." };
  const problem = checkAnswer(answer);
  if (problem) return { ok: false, message: problem };
  return { ok: true, key: { guide: q.markingGuide ?? [], modelAnswer: q.explanation } };
}

/** Asks an online model which guide points the answer earns. A suggestion only: the student saves the final ticks. */
export async function suggestTheoryMarks(questionId: string, answer: string): Promise<Result<{ marking: AiMarking }>> {
  const access = await ssceAccess();
  if (!access.ok) return { ok: false, message: access.message };
  const q = theoryQuestion(questionId);
  if (!q) return { ok: false, message: "Question not found." };
  const problem = checkAnswer(answer);
  if (problem) return { ok: false, message: problem };
  const subject = getSubject(q.subtopicId.split(".").slice(0, 2).join("."))?.name ?? "this subject";
  const { marking, limited } = await markTheoryAnswer({ subject, stem: q.stem, guide: q.markingGuide ?? [], answer: answer.trim() });
  if (!marking && limited) return { ok: false, message: limitLine(limited, "theory") };
  if (!marking) return { ok: false, message: "The online marker did not answer. Mark it yourself against the guide." };
  return { ok: true, marking };
}

/** Saves the student's marks. The score is computed here from the ticks, never taken from the browser. */
export async function saveTheoryMarks(
  questionId: string,
  answer: string,
  awarded: number[],
  method: "self" | "ai",
): Promise<Result<{ marks: number; outOf: number }>> {
  const access = await ssceAccess();
  if (!access.ok) return { ok: false, message: access.message };
  const q = theoryQuestion(questionId);
  if (!q) return { ok: false, message: "Question not found." };
  const problem = checkAnswer(answer);
  if (problem) return { ok: false, message: problem };

  const points = q.markingGuide?.length ?? 0;
  const attempt = {
    questionId,
    subjectId: q.subtopicId.split(".").slice(0, 2).join("."),
    at: new Date().toISOString(),
    awarded: cleanAwarded(Array.isArray(awarded) ? awarded : [], points),
    points,
    method: method === "ai" ? ("ai" as const) : ("self" as const),
    answer: answer.trim(),
  };
  const trail: EvidenceEvent[] = [];
  await updateProfile((profile) => applyTheoryAttempt(profile, q, attempt, todayIso(), trail));
  await logEvidence(access.profileId, trail);
  const score = theoryScore(attempt);
  return { ok: true, marks: score.marks, outOf: score.outOf };
}
