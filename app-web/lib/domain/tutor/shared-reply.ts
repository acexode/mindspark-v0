import type { Curriculum } from "@/lib/domain/student/curriculum";
import type { EducationLevel } from "@/lib/domain/student/types";
import { chipsFor } from "./chips";

/** The parts of a tutor request that decide whether its reply could be the same for every student. */
export interface SharedReplyRequest {
  userMessage?: string;
  history?: ReadonlyArray<unknown>;
  skill?: string;
  selection?: unknown;
  alternateExplanation?: boolean;
  questionId?: string;
  subtopicId?: string;
  /** A misconception the student is working on is about this student: never shared. */
  misconceptionId?: string;
  studentAnswer?: { optionId?: string; optionIds?: readonly string[]; value?: string };
}

/**
 * True when a tutor turn's prompt can be built from nothing the student wrote or did elsewhere, so one model reply
 * can serve everyone who sends it. Deliberately narrow:
 * - the first turn of a conversation (no history), with no dialogue skill, highlighted passage or "explain differently";
 * - the message is exactly one of the app's own quick-question chips for the student's level (never typed text), and
 *   not "Quiz me", which should give a different question each time;
 * - on a question, the answer was a choice of options (a typed answer is the student's own words);
 * - on a lesson, a unit is named and no question is attached.
 * The caller must then build the prompt without the student's learning memory. The cache key is a hash of the whole
 * prompt, so the level, age band, lesson text and prompt version are all part of it.
 */
export function isSharedReplyTurn(request: SharedReplyRequest, level: EducationLevel, curriculum?: Curriculum): boolean {
  if ((request.history?.length ?? 0) > 0 || request.skill || request.selection || request.alternateExplanation || request.misconceptionId) return false;
  const message = request.userMessage?.trim();
  if (!message) return false;

  if (request.questionId) {
    const answer = request.studentAnswer ?? {};
    const chose = Boolean(answer.optionId) || (answer.optionIds?.length ?? 0) > 0;
    if (!chose || answer.value !== undefined) return false;
    return chipsFor(level, "question", curriculum).some((chip) => !chip.quiz && chip.prompt === message);
  }
  if (!request.subtopicId) return false;
  return chipsFor(level, "lesson", curriculum).some((chip) => !chip.quiz && chip.prompt === message);
}
