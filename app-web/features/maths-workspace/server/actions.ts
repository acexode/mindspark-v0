"use server";

import { getQuestionById } from "@/lib/content/loader";
import { checkWork, type WorkCheck } from "@/lib/domain/maths-workspace/check";
import { answerFromLine } from "@/lib/domain/maths-workspace/grade";
import { cleanCount, parseLines, parseRef } from "@/lib/domain/maths-workspace/input";
import { tutorEventMode } from "@/lib/domain/learning-memory/strategy";
import { logEvidence } from "@/lib/server/evidence/store";
import { workspaceHint, type WorkspaceHint } from "@/lib/server/maths-workspace/hint";
import { saveDraft } from "@/lib/server/maths-workspace/drafts";
import { resolveProblem } from "@/lib/server/maths-workspace/problems";
import { currentSessionId } from "@/lib/server/profile/store";
import { submitAnswer, type AnswerResult } from "@/features/learning/server/answer-actions";

const UNAVAILABLE = "This problem can't be opened in the workspace.";
const BAD_LINES = "Those lines could not be read. Refresh the page and try again.";

function inputs(ref: unknown, rawLines: unknown) {
  const problemRef = parseRef(ref);
  const problem = problemRef ? resolveProblem(problemRef) : null;
  const lines = parseLines(rawLines);
  return { problem, lines };
}

/** Checks every line typed so far. Nothing is recorded: checking is free and can be asked as often as the student likes. */
export async function checkWorkspace(ref: string, lines: string[]): Promise<{ ok: true; check: WorkCheck } | { ok: false; message: string }> {
  const input = inputs(ref, lines);
  if (!input.problem) return { ok: false, message: UNAVAILABLE };
  if (!input.lines) return { ok: false, message: BAD_LINES };
  return { ok: true, check: checkWork(input.problem, input.lines) };
}

/** One hint: from the tutor when it can, otherwise the quick hint. A tutor hint counts as a tutor turn for memory. */
export async function askWorkspaceHint(ref: string, lines: string[]): Promise<{ ok: true; hint: WorkspaceHint } | { ok: false; message: string }> {
  const input = inputs(ref, lines);
  if (!input.problem) return { ok: false, message: UNAVAILABLE };
  if (!input.lines) return { ok: false, message: BAD_LINES };
  const hint = await workspaceHint(input.problem, input.lines, checkWork(input.problem, input.lines));
  if (hint.source === "tutor" && input.problem.subtopicId) {
    const mode = tutorEventMode({ mode: "hint", onQuestion: false });
    await logEvidence(await currentSessionId(), [{ k: "tutor", at: new Date().toISOString(), sub: input.problem.subtopicId, mode }]);
  }
  return { ok: true, hint };
}

export interface WorkspaceSubmitContext {
  hintsUsed?: number;
  /** Lines the checker flagged on the way: each counts as another try, as a wrong answer would in practice. */
  slips?: number;
  ms?: number;
}

/**
 * Grades the final line of a bank question through the same path as practice (mastery, XP, notebook, evidence).
 * Only a finished, checked solution can be submitted; working lines grade nothing.
 */
export async function submitWorkspaceAnswer(
  ref: string,
  lines: string[],
  context: WorkspaceSubmitContext = {},
): Promise<{ ok: true; result: AnswerResult } | { ok: false; message: string }> {
  const input = inputs(ref, lines);
  if (!input.problem?.questionId) return { ok: false, message: UNAVAILABLE };
  if (!input.lines || input.lines.length === 0) return { ok: false, message: BAD_LINES };
  const check = checkWork(input.problem, input.lines);
  if (!check.solved) return { ok: false, message: "Finish the working first: the last line should be your answer." };

  const question = getQuestionById(input.problem.questionId);
  const answer = question ? answerFromLine(input.problem, question, check.answer ?? input.lines[input.lines.length - 1]!) : null;
  if (!question || !answer) return { ok: false, message: "That answer could not be read. Write it as a plain value." };

  const result = await submitAnswer(question.id, answer, {
    surface: "workspace",
    hintsUsed: cleanCount(context.hintsUsed),
    attempts: 1 + Math.min(4, cleanCount(context.slips)),
    ms: typeof context.ms === "number" && Number.isFinite(context.ms) ? context.ms : undefined,
  });
  if ("error" in result) return { ok: false, message: result.error };
  const profileId = await currentSessionId();
  if (profileId) await saveDraft(profileId, input.problem.ref, []);
  return { ok: true, result };
}

/**
 * Keeps the lines typed so far on a problem, so a reload picks up where the student was (an empty list clears it).
 * Scratch work only: nothing is graded or recorded. Without a profile there is nowhere to keep it, which is fine.
 */
export async function saveWorkspaceDraft(ref: string, lines: string[]): Promise<{ ok: boolean }> {
  const input = inputs(ref, lines);
  const profileId = await currentSessionId();
  if (!input.problem || !input.lines || !profileId) return { ok: false };
  await saveDraft(profileId, input.problem.ref, input.lines);
  return { ok: true };
}
