import "server-only";
import { getQuestionById, getQuestionsForSubject, getSubject, getSubtopic, idSlug } from "@/lib/content/loader";
import type { Question, Subject } from "@/lib/content/schema";
import { problemFromQuestion, type KeyedProblem } from "@/lib/domain/maths-workspace/problems";

/**
 * The workspace's problems, worked out from the question bank on first use and remembered per question (keyed by
 * its text and key, so an edited question is read again). Secondary subjects only for now: university courses have
 * few questions with a single checkable answer, and their banks live in the content database.
 */
const memo = new Map<string, KeyedProblem | null>();
const MEMO_LIMIT = 20_000;

function memoKey(question: Question): string {
  return [question.id, question.type, question.stem, question.correctOptionId ?? "", String(question.correctValue ?? ""), JSON.stringify(question.options ?? [])].join("\u0000");
}

function problemFor(question: Question): KeyedProblem | null {
  const key = memoKey(question);
  if (memo.has(key)) return memo.get(key)!;
  const problem = problemFromQuestion(question);
  if (memo.size >= MEMO_LIMIT) memo.clear();
  memo.set(key, problem);
  return problem;
}

export function subjectHasWorkspace(subject: Subject): boolean {
  return subject.level === "secondary";
}

export function problemsForSubject(subjectId: string): KeyedProblem[] {
  const subject = getSubject(subjectId);
  if (!subject || !subjectHasWorkspace(subject)) return [];
  return getQuestionsForSubject(subjectId)
    .map(problemFor)
    .filter((p): p is KeyedProblem => p !== null);
}

export function problemsForTopic(subjectId: string, topicId: string): KeyedProblem[] {
  return problemsForSubject(subjectId).filter((p) => p.subtopicId?.startsWith(`${topicId}.`));
}

/** The problem behind a workspace reference. "ex:" problems (worked examples) are wired in at integration. */
export function resolveProblem(ref: string): KeyedProblem | null {
  if (!ref.startsWith("q:")) return null;
  const question = getQuestionById(ref.slice(2));
  if (!question) return null;
  const entry = getSubtopic(question.subtopicId);
  if (!entry || !subjectHasWorkspace(entry.subject)) return null;
  return problemFor(question);
}

/** Where a bank question is worked step by step: /workspace/<subject>/<topic>/<subtopic>/<q007>. */
export function workspaceHref(questionId: string): string | null {
  const question = getQuestionById(questionId);
  const entry = question ? getSubtopic(question.subtopicId) : null;
  if (!question || !entry) return null;
  return `/workspace/${idSlug(entry.subject.id)}/${idSlug(entry.topic.id)}/${idSlug(entry.subtopic.id)}/${idSlug(question.id)}`;
}

/** Question ids, from a set, that can be worked in the workspace, with where to go. */
export function workspaceLinks(questionIds: readonly string[], subjectId: string): Record<string, string> {
  const usable = new Set(problemsForSubject(subjectId).map((p) => p.questionId));
  const links: Record<string, string> = {};
  for (const id of questionIds) {
    if (!usable.has(id)) continue;
    const href = workspaceHref(id);
    if (href) links[id] = href;
  }
  return links;
}
