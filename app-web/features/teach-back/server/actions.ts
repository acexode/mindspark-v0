"use server";

import { combinedAnswer, coverage, followUpQuestion, keepBest, MAX_ANSWER_CHARS, MIN_WORDS, pickFollowUp } from "@/lib/domain/teach-back/result";
import { wordCount } from "@/lib/domain/teach-back/text";
import type { LimitKind } from "@/lib/domain/ai-usage/limits";
import type { TeachBackAttempt } from "@/lib/domain/teach-back/types";
import type { TeachBackView } from "@/lib/domain/teach-back/view";
import { currentSessionId, readProfileOrDefault } from "@/lib/server/profile/store";
import { lastAttempt, NEVER } from "@/lib/server/teach-back/attempts";
import { teachBackContext } from "@/lib/server/teach-back/context";
import { markExplanation } from "@/lib/server/teach-back/mark";
import { recordTeachBack } from "@/lib/server/teach-back/record";

/** `limited`: today's tutor time was used up, so the quick check marked this one (said once, on this result). */
export type TeachBackActionResult = { ok: true; view: TeachBackView; limited?: LimitKind } | { ok: false; message: string };

/** Follow-up answers can be short: one good sentence is enough. */
const MIN_FOLLOW_UP_WORDS = 3;

function checkText(raw: unknown, minWords: number): { text: string } | { message: string } {
  if (typeof raw !== "string") return { message: "Write your explanation first." };
  const text = raw.trim();
  if (text.length > MAX_ANSWER_CHARS) return { message: `Keep it under ${MAX_ANSWER_CHARS.toLocaleString()} characters.` };
  if (wordCount(text) < minWords) {
    return { message: minWords === MIN_WORDS ? "Write a little more first: a few sentences, as if you were teaching it." : "Add a sentence or two first." };
  }
  return { text };
}

async function contextFor(subtopicId: unknown) {
  if (typeof subtopicId !== "string" || subtopicId.length > 200) return null;
  return teachBackContext(subtopicId, await readProfileOrDefault());
}

const UNAVAILABLE = "Teach Me Back is not available for this lesson.";

/** Marks a first explanation, saves it, and picks one follow-up question on the biggest gap. */
export async function submitTeachBack(subtopicId: string, answer: string): Promise<TeachBackActionResult> {
  const ctx = await contextFor(subtopicId);
  if (!ctx) return { ok: false, message: UNAVAILABLE };
  const checked = checkText(answer, MIN_WORDS);
  if ("message" in checked) return { ok: false, message: checked.message };

  const marked = await markExplanation({ spec: ctx.spec, answer: checked.text, lesson: ctx.lessonText, audience: ctx.audience });
  if (!marked.ok) return { ok: false, message: marked.message };

  const gap = pickFollowUp(ctx.spec.points, marked.marking.points);
  const now = new Date();
  const attempt: TeachBackAttempt = {
    id: ctx.spec.subtopicId,
    answer: checked.text,
    ...(gap ? { followUp: { pointId: gap.id, question: followUpQuestion(gap, marked.modelFollowUp) } } : {}),
    marking: marked.marking,
    coverage: coverage(marked.marking.points),
    savedAt: now.toISOString(),
    deadline: NEVER,
  };
  return { ok: true, view: await recordTeachBack(ctx.spec, attempt, now), limited: marked.limited };
}

/** Marks the answer to the follow-up together with the first explanation; the result can only improve. */
export async function answerTeachBackFollowUp(subtopicId: string, answer: string): Promise<TeachBackActionResult> {
  const ctx = await contextFor(subtopicId);
  if (!ctx) return { ok: false, message: UNAVAILABLE };
  const checked = checkText(answer, MIN_FOLLOW_UP_WORDS);
  if ("message" in checked) return { ok: false, message: checked.message };

  const previous = await lastAttempt(await currentSessionId(), ctx.spec.subtopicId);
  if (!previous?.followUp || previous.followUp.answer) return { ok: false, message: "There is no follow-up question waiting. Write a new explanation instead." };

  const both = combinedAnswer(previous.answer, checked.text);
  const marked = await markExplanation({ spec: ctx.spec, answer: both, lesson: ctx.lessonText, audience: ctx.audience });
  if (!marked.ok) return { ok: false, message: marked.message };

  const marking = keepBest(previous.marking, marked.marking);
  const now = new Date();
  const attempt: TeachBackAttempt = {
    ...previous,
    followUp: { ...previous.followUp, answer: checked.text },
    marking,
    coverage: coverage(marking.points),
    savedAt: now.toISOString(),
  };
  return { ok: true, view: await recordTeachBack(ctx.spec, attempt, now), limited: marked.limited };
}
