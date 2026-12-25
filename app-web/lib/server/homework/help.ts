import "server-only";
import { getQuestions, getWorkedExamples } from "@/lib/content/loader";
import { gradeAnswer } from "@/lib/domain/assessment/grading";
import type { LimitKind } from "@/lib/domain/ai-usage/limits";
import { eligible } from "@/lib/domain/homework/bank";
import { offlineReply } from "@/lib/domain/homework/offline";
import { checkableFor, reviewMaths } from "@/lib/domain/homework/review";
import { exampleText, pickTeachExample, type TeachExample } from "@/lib/domain/homework/similar";
import { MAX_TURNS, type AttemptReview, type HelpMode, type HelpTurn, type HomeworkItem, type HomeworkSession, type PrivateAnswer } from "@/lib/domain/homework/types";
import type { StudentProfile } from "@/lib/domain/student/types";
import type { TutorProvider } from "@/lib/server/ai/providers";
import { offlineTopic } from "./catalogue";
import { changeHomework, getHomework } from "./store";
import { askHomeworkTutor, solveQuestion } from "./tutor";

/**
 * Help and attempt review for one homework question. Slow work (working out the private answer, asking the tutor)
 * happens first; the session is then changed in one locked step. With no model, a spent allowance, or a reply that
 * gave the answer away, the offline help built from the lesson is used, and the turn says so.
 */
type Options = { providers?: readonly TutorProvider[]; now?: Date };
type HelpProfile = Pick<StudentProfile, "ageBand" | "educationLevel" | "classLevel">;

export type HelpResult =
  | { ok: true; session: HomeworkSession; limited: LimitKind | null; guarded: boolean }
  | { ok: false; message: string };

/** The similar example for Teach me, from the mapped subtopic's content. Never the student's own question. */
export function teachExampleFor(item: Pick<HomeworkItem, "text" | "mapping" | "turns" | "check" | "practice">, solution: PrivateAnswer | null = null): TeachExample | null {
  const subtopicId = item.mapping?.subtopicId;
  if (!subtopicId) return null;
  const worked = getWorkedExamples(subtopicId).map((w) => ({ id: w.id, title: w.title, problem: w.problem, steps: w.steps.map((s) => ({ math: s.math, why: s.why })), answer: w.answer, check: w.check }));
  // Never a question the student is about to answer here as a check or practice.
  const offered = new Set([...(item.check?.questionIds ?? []), ...(item.practice?.questionIds ?? [])]);
  const bank = eligible(getQuestions(subtopicId), item.text)
    .filter((q) => q.explanation.trim().length > 40 && !offered.has(q.id))
    .slice(0, 12)
    .map((q) => ({ id: q.id, stem: q.stem, answerLabel: gradeAnswer(q, {}).correctAnswerLabel, explanation: q.explanation }));
  const taught = item.turns.filter((t) => t.role === "tutor" && t.mode === "teach").length;
  return pickTeachExample(item.text, worked, bank, taught, solution?.values ?? []);
}

async function ensureSolution(item: HomeworkItem, options: Options): Promise<PrivateAnswer | null> {
  // A failed attempt (null) is tried again: it usually means no model was free last time.
  if (item.solution) return item.solution;
  return solveQuestion(item.text, options);
}

function find(session: HomeworkSession | null, itemId: string): HomeworkItem | null {
  return session?.stage === "working" ? (session.items.find((i) => i.id === itemId) ?? null) : null;
}

export async function requestHelp(
  profileId: string,
  sessionId: string,
  itemId: string,
  mode: HelpMode,
  message: string | undefined,
  profile: HelpProfile,
  options: Options = {},
): Promise<HelpResult> {
  const item = find(await getHomework(profileId, sessionId), itemId);
  if (!item) return { ok: false, message: "That question could not be found." };

  const solution = await ensureSolution(item, options);
  const example = mode === "teach" ? teachExampleFor(item, solution) : null;
  const answer = await askHomeworkTutor({ kind: mode, item, solution, profile, message, example: example ? exampleText(example) : undefined }, options);

  const at = (options.now ?? new Date()).toISOString();
  const tutorTurns = item.turns.filter((t) => t.role === "tutor" && t.mode === mode).length;
  const studentTurn: HelpTurn = { role: "student", mode, text: message?.trim() || defaultAsk(mode), at };
  const tutorTurn: HelpTurn = {
    role: "tutor",
    mode,
    text: answer.text ?? offlineReply(mode, offlineTopic(item.mapping?.subtopicId), tutorTurns, example !== null),
    source: answer.text ? "ai" : "offline",
    at,
    ...(example ? { example: { kind: example.kind, id: example.id } } : {}),
  };

  const session = await changeHomework(profileId, sessionId, (current) => ({
    ...current,
    items: current.items.map((i) => (i.id === itemId ? { ...i, solution: i.solution ?? solution, turns: [...i.turns, studentTurn, tutorTurn].slice(-MAX_TURNS) } : i)),
  }));
  if (!session) return { ok: false, message: "That homework could not be found." };
  const limited = answer.text === null ? answer.limited : null;
  return { ok: true, session, limited, guarded: answer.text === null && Boolean(answer.leaked) };
}

/** What a button press reads as in the conversation. */
export function defaultAsk(mode: HelpMode): string {
  return mode === "hint" ? "Hint me" : mode === "guide" ? "Guide me" : "Teach me";
}

export type ReviewResult = { ok: true; session: HomeworkSession; limited: LimitKind | null } | { ok: false; message: string };

/**
 * Reviews the student's attempt. Maths the step checker can follow is checked line by line, exactly, with no model;
 * anything else goes to the tutor (which never writes the corrected line); with no model, the page says what still
 * works.
 */
export async function reviewAttempt(
  profileId: string,
  sessionId: string,
  itemId: string,
  input: { lines?: readonly string[]; text?: string },
  profile: HelpProfile,
  options: Options = {},
): Promise<ReviewResult> {
  const item = find(await getHomework(profileId, sessionId), itemId);
  if (!item) return { ok: false, message: "That question could not be found." };
  const at = (options.now ?? new Date()).toISOString();
  const problem = checkableFor(item.text);
  let review: AttemptReview;
  let solution = item.solution;
  let limited: LimitKind | null = null;

  if (problem && input.lines && input.lines.length > 0) {
    const { check, message } = reviewMaths(problem, input.lines);
    review = { at, kind: "maths", lines: [...input.lines], start: problem.start, checks: check.lines, firstProblem: check.firstProblem, solved: check.solved, text: message, source: "offline" };
  } else {
    const working = (input.text ?? input.lines?.join("\n") ?? "").trim();
    if (!working) return { ok: false, message: "Write your working first." };
    solution = await ensureSolution(item, options);
    const answer = await askHomeworkTutor({ kind: "review", item, solution, profile, working }, options);
    limited = answer.text === null ? answer.limited : null;
    review = answer.text
      ? { at, kind: "tutor", lines: [working], text: answer.text, source: "ai" }
      : {
          at,
          kind: "unavailable",
          lines: [working],
          source: "offline",
          text:
            "Checking written working needs a model, and none is available just now. Compare your steps with the similar example under Teach me, or ask Guide me to take you through it one step at a time.",
        };
  }

  const session = await changeHomework(profileId, sessionId, (current) => ({
    ...current,
    items: current.items.map((i) => (i.id === itemId ? { ...i, solution: i.solution ?? solution, attempt: review } : i)),
  }));
  if (!session) return { ok: false, message: "That homework could not be found." };
  return { ok: true, session, limited };
}
