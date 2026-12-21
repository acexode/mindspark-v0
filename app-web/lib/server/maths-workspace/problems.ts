import "server-only";
import { getQuestionById, getQuestionsForSubject, getSubject, getSubtopic, getWorkedExample, idSlug } from "@/lib/content/loader";
import type { Question, Subject } from "@/lib/content/schema";
import { problemFromQuestion, problemFromStatement, type KeyedProblem } from "@/lib/domain/maths-workspace/problems";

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

/** A worked example id is `{subtopicId}.weNN`. */
function exampleSubtopicId(exampleId: string): string {
  return exampleId.replace(/\.we\d+$/, "");
}

const exampleMemo = new Map<string, KeyedProblem | null>();

/**
 * A worked example as a workspace problem, worked without looking: its problem and final answer are read here on
 * the server, never from the public example. Null when the example is not one equation or value the checker can
 * follow. Nothing is graded for these.
 */
function exampleProblem(exampleId: string): KeyedProblem | null {
  const example = getWorkedExample(exampleId);
  if (!example) return null;
  const entry = getSubtopic(exampleSubtopicId(example.id));
  if (!entry || !subjectHasWorkspace(entry.subject)) return null;
  const key = [example.id, example.problem, example.answer].join("\u0000");
  if (!exampleMemo.has(key)) {
    if (exampleMemo.size >= MEMO_LIMIT) exampleMemo.clear();
    exampleMemo.set(key, problemFromStatement({ id: example.id, statement: example.problem, finalAnswer: example.answer, subtopicId: exampleSubtopicId(example.id) }));
  }
  return exampleMemo.get(key)!;
}

/** The problem behind a workspace reference: "q:<question id>" (graded) or "ex:<worked example id>" (not graded). */
export function resolveProblem(ref: string): KeyedProblem | null {
  if (ref.startsWith("ex:")) return exampleProblem(ref.slice(3));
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

/** Where a worked example is worked without looking: /workspace/<subject>/<topic>/<subtopic>/<we01>. */
export function exampleWorkspaceHref(exampleId: string): string | null {
  const example = getWorkedExample(exampleId);
  const entry = example ? getSubtopic(exampleSubtopicId(example.id)) : null;
  if (!example || !entry || !exampleProblem(exampleId)) return null;
  return `/workspace/${idSlug(entry.subject.id)}/${idSlug(entry.topic.id)}/${idSlug(entry.subtopic.id)}/${idSlug(example.id)}`;
}

/**
 * "Try it yourself" after a worked example: a graded bank problem from the same subtopic when there is one (a new
 * problem, not the one just shown), otherwise the example itself, worked without looking. Null when neither works.
 */
export function tryItYourselfFor(exampleId: string): { href: string; kind: "similar" | "same" } | null {
  const example = getWorkedExample(exampleId);
  if (!example) return null;
  const entry = getSubtopic(exampleSubtopicId(example.id));
  if (!entry) return null;
  const similar = problemsForSubject(entry.subject.id).find((p) => p.subtopicId === exampleSubtopicId(example.id) && p.questionId);
  const similarHref = similar?.questionId ? workspaceHref(similar.questionId) : null;
  if (similarHref) return { href: similarHref, kind: "similar" };
  const sameHref = exampleWorkspaceHref(exampleId);
  return sameHref ? { href: sameHref, kind: "same" } : null;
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
