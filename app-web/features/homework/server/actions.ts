"use server";

import { revalidatePath } from "next/cache";
import type { SubmittedAnswer } from "@/lib/domain/assessment/grading";
import type { LimitKind } from "@/lib/domain/ai-usage/limits";
import { parseConfirmed } from "@/lib/domain/homework/extract";
import { HELP_MODES, MAX_MESSAGE_CHARS, type HelpMode } from "@/lib/domain/homework/types";
import { parseLines } from "@/lib/domain/maths-workspace/input";
import { submitAnswer, type AnswerContext, type AnswerResult } from "@/features/learning/server/answer-actions";
import { homeworkAccess } from "@/lib/server/homework/access";
import { requestHelp, reviewAttempt } from "@/lib/server/homework/help";
import { bankSetOf, chooseSubtopic, confirmSession, recordBankAnswer, skipCheck } from "@/lib/server/homework/session";
import { deleteBoard, linkedId } from "@/lib/server/board/store";
import { deleteHomework, getHomework } from "@/lib/server/homework/store";
import { buildSessionView, type SessionView } from "@/lib/server/homework/view";

/**
 * Homework actions. Every one checks access, takes the session from the student's own store by id, and returns the
 * page's view of it (never the private answers). Grading of bank questions is the ordinary practice action's.
 */
export type ActionResult = { ok: true; view: SessionView; limited?: LimitKind | null; guarded?: boolean } | { ok: false; message: string };

const ID = /^hw-[a-z0-9-]{4,40}$/;
const ITEM = /^q\d{1,2}$/;

async function viewOf(profileId: string, id: string): Promise<SessionView | null> {
  const [session, access] = await Promise.all([getHomework(profileId, id), homeworkAccess()]);
  return session && access.ok ? buildSessionView(session, access.profile) : null;
}

export async function confirmHomework(id: string, questions: unknown): Promise<ActionResult> {
  const access = await homeworkAccess();
  if (!access.ok) return { ok: false, message: access.message };
  if (!ID.test(id)) return { ok: false, message: "That homework could not be found." };
  const confirmed = parseConfirmed(questions);
  if (!confirmed) return { ok: false, message: "Keep at least one question, and no more than twelve." };
  const result = await confirmSession(access.profileId, id, confirmed, access.profile);
  if (!result.ok) return result;
  revalidatePath("/homework");
  return { ok: true, view: buildSessionView(result.session, access.profile) };
}

export async function askHomeworkHelp(id: string, itemId: string, mode: string, message?: string): Promise<ActionResult> {
  const access = await homeworkAccess();
  if (!access.ok) return { ok: false, message: access.message };
  if (!ID.test(id) || !ITEM.test(itemId) || !HELP_MODES.includes(mode as HelpMode)) return { ok: false, message: "That question could not be found." };
  if (message !== undefined && (typeof message !== "string" || message.length > MAX_MESSAGE_CHARS)) {
    return { ok: false, message: `Keep your message under ${MAX_MESSAGE_CHARS.toLocaleString("en")} characters.` };
  }
  const result = await requestHelp(access.profileId, id, itemId, mode as HelpMode, message, access.profile);
  if (!result.ok) return result;
  return { ok: true, view: buildSessionView(result.session, access.profile), limited: result.limited, guarded: result.guarded };
}

export async function reviewHomeworkAttempt(id: string, itemId: string, attempt: { lines?: unknown; text?: unknown }): Promise<ActionResult> {
  const access = await homeworkAccess();
  if (!access.ok) return { ok: false, message: access.message };
  if (!ID.test(id) || !ITEM.test(itemId)) return { ok: false, message: "That question could not be found." };
  const lines = attempt.lines === undefined ? undefined : parseLines(attempt.lines);
  if (attempt.lines !== undefined && !lines) return { ok: false, message: "Those lines could not be read." };
  const text = typeof attempt.text === "string" ? attempt.text.slice(0, 4_000) : undefined;
  const result = await reviewAttempt(access.profileId, id, itemId, { lines: lines ?? undefined, text }, access.profile);
  if (!result.ok) return result;
  return { ok: true, view: buildSessionView(result.session, access.profile), limited: result.limited };
}

export async function chooseHomeworkSubtopic(id: string, itemId: string, subtopicId: string): Promise<ActionResult> {
  const access = await homeworkAccess();
  if (!access.ok) return { ok: false, message: access.message };
  if (!ID.test(id) || !ITEM.test(itemId) || typeof subtopicId !== "string") return { ok: false, message: "That question could not be found." };
  await chooseSubtopic(access.profileId, id, itemId, subtopicId, access.profile);
  const view = await viewOf(access.profileId, id);
  return view ? { ok: true, view } : { ok: false, message: "That homework could not be found." };
}

export async function skipHomeworkCheck(id: string, itemId: string): Promise<ActionResult> {
  const access = await homeworkAccess();
  if (!access.ok) return { ok: false, message: access.message };
  if (!ID.test(id) || !ITEM.test(itemId)) return { ok: false, message: "That question could not be found." };
  await skipCheck(access.profileId, id, itemId);
  const view = await viewOf(access.profileId, id);
  return view ? { ok: true, view } : { ok: false, message: "That homework could not be found." };
}

/**
 * Answers a bank question offered beside a homework question. Only a question in that set can be answered here; it
 * is then graded by the ordinary practice action (mastery, XP, evidence), with the surface "homework".
 */
export async function submitHomeworkAnswer(
  id: string,
  itemId: string,
  questionId: string,
  answer: SubmittedAnswer,
  context: AnswerContext = {},
): Promise<AnswerResult | { error: string }> {
  const access = await homeworkAccess();
  if (!access.ok) return { error: access.message };
  const session = ID.test(id) ? await getHomework(access.profileId, id) : null;
  const item = session?.items.find((i) => i.id === itemId);
  if (!item || !bankSetOf(item, questionId)) return { error: "Question not found" };
  const result = await submitAnswer(questionId, answer, { ...context, surface: "homework" });
  if (!("error" in result)) await recordBankAnswer(access.profileId, id, itemId, questionId, result.correct);
  return result;
}

export async function deleteHomeworkSession(id: string): Promise<{ ok: boolean }> {
  const access = await homeworkAccess();
  if (!access.ok || !ID.test(id)) return { ok: false };
  const session = await getHomework(access.profileId, id);
  const ok = await deleteHomework(access.profileId, id);
  if (ok) for (const item of session?.items ?? []) await deleteBoard(access.profileId, linkedId({ kind: "homework", ref: `${id}:${item.id}` }));
  revalidatePath("/homework");
  return { ok };
}
