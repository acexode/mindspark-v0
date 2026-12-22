import "server-only";
import { getSubject } from "@/lib/content/loader";
import type { InlineMedia } from "@/lib/content/schema";
import { readClassCode } from "@/lib/domain/classes/code";
import { letterAt, markPaper, paperFor, placeId, readAnswers, scoreOf, showAnswers } from "@/lib/domain/classes/paper";
import { acceptsAnswers, attemptEnd, deadlineFor, testState, type TestState } from "@/lib/domain/classes/schedule";
import type { ClassRoom, ClassTest, TestAttempt } from "@/lib/domain/classes/types";
import { LIMITS, textProblem, tidy } from "@/lib/domain/classes/words";
import { signInAttemptKey } from "@/lib/domain/auth/rate-limit";
import { allowSignInAttempt } from "@/lib/server/auth/attempt-store";
import { answerKey, questionsFor, sourceOf } from "./bank";
import { finished } from "./settle";
import { classRepo } from "./store";
import type { Outcome } from "./teacher";

/**
 * A student's side of a class: joining, leaving, sitting a test, seeing how it went. The id always comes from
 * lib/server/classes/access.ts. Nothing returned here holds another student, the class code, or (before a test closes) a
 * mark or a key.
 */
export const MAX_MEMBERS = 200;
export const MAX_MEMBERSHIPS = 20;

const no = (message: string) => ({ ok: false, message }) as const;
const GONE = no("This test isn't here any more. Ask your teacher.");

/** What a student is told about a class before they agree to join it. */
export interface ClassFace {
  id: string;
  name: string;
  classLevel: string;
  subjects: string[];
  teacher: string;
  school?: string;
}

async function faceOf(room: ClassRoom): Promise<ClassFace> {
  const teacher = await classRepo().getTeacher(room.teacherId);
  return {
    id: room.id,
    name: room.name,
    classLevel: room.classLevel,
    subjects: room.subjectIds.flatMap((id) => getSubject(id)?.name ?? []),
    teacher: teacher?.name ?? "Your teacher",
    ...(teacher?.school ? { school: teacher.school } : {}),
  };
}

/** Looks a code up. Tries are counted, so codes can't be guessed one after another. */
async function roomByCode(profileId: string, raw: string): Promise<Outcome<{ room: ClassRoom }>> {
  const code = readClassCode(raw);
  if (!code) return no("A class code is six letters and numbers, like KHM 4R7. Check it and try again.");
  if (!(await allowSignInAttempt(signInAttemptKey("class-code", profileId)))) return no("That's a lot of tries. Wait a minute, then try again.");
  const room = await classRepo().classByCode(code);
  if (!room) return no("No class has that code. Check it with your teacher: codes can change.");
  if (!room.joining) return no("This class isn't taking new students just now. Ask your teacher to open joining.");
  return { ok: true, room };
}

export async function previewClass(profileId: string, raw: string): Promise<Outcome<{ face: ClassFace; already: boolean }>> {
  const found = await roomByCode(profileId, raw);
  if (!found.ok) return found;
  const already = (await classRepo().membershipsOf(profileId)).some((m) => m.classId === found.room.id);
  return { ok: true, face: await faceOf(found.room), already };
}

export async function joinClass(profileId: string, raw: string, rawName: string, agreed: boolean): Promise<Outcome<{ classId: string }>> {
  if (!agreed) return no("Tick the box to say you agree before you join.");
  const name = tidy(rawName);
  const problem = textProblem(name, "Your name", LIMITS.studentName);
  if (problem) return no(problem);
  const found = await roomByCode(profileId, raw);
  if (!found.ok) return found;
  const mine = await classRepo().membershipsOf(profileId);
  if (mine.some((m) => m.classId === found.room.id)) return { ok: true, classId: found.room.id };
  if (mine.length >= MAX_MEMBERSHIPS) return no(`You can be in ${MAX_MEMBERSHIPS} classes at most. Leave one first.`);
  const added = await classRepo().addMember({ id: crypto.randomUUID(), classId: found.room.id, profileId, name, joinedAt: new Date().toISOString() }, MAX_MEMBERS);
  return added ? { ok: true, classId: found.room.id } : no("This class is full. Ask your teacher.");
}

/** Leaving hides the student and their marks from the teacher at once. Their attempts stay theirs until they come back or delete their account. */
export async function leaveClass(profileId: string, classId: string): Promise<void> {
  await classRepo().removeMember(classId, { profileId });
}

/* ------------------------------------------------ what a student sees */

export interface TestCard {
  id: string;
  classId: string;
  title: string;
  subject: string;
  questions: number;
  minutes: number;
  opensAt: string;
  closesAt: string;
  state: Exclude<TestState, "draft">;
  mine: "not-started" | "working" | "handed-in" | "missed";
  /** Only once the test has closed. */
  score: { right: number; total: number; percent: number } | null;
}

function cardOf(test: ClassTest, attempt: TestAttempt | null, now: number): TestCard {
  const state = testState(test, now) as TestCard["state"];
  const over = attempt ? Boolean(attempt.submittedAt) || now >= attemptEnd(attempt, test) : false;
  const done = attempt && state === "closed" ? finished(attempt, test, now) : null;
  return {
    id: test.id,
    classId: test.classId,
    title: test.title,
    subject: getSubject(test.subjectId)?.name ?? "",
    questions: test.questionIds.length,
    minutes: test.minutes,
    opensAt: test.opensAt,
    closesAt: test.closesAt,
    state,
    mine: attempt ? (over ? "handed-in" : "working") : state === "closing" || state === "closed" ? "missed" : "not-started",
    score: done?.marks ? scoreOf(done.marks) : null,
  };
}

export interface MyClass {
  face: ClassFace;
  joinedAs: string;
  /** Newest closing time first. */
  tests: TestCard[];
}

export async function myClasses(profileId: string, now = Date.now()): Promise<MyClass[]> {
  const repo = classRepo();
  const mine = await repo.membershipsOf(profileId);
  if (mine.length === 0) return [];
  const ids = mine.map((m) => m.classId);
  const [rooms, tests, attempts] = await Promise.all([repo.getClasses(ids), repo.testsOf(ids), repo.attemptsBy(profileId)]);
  const byTest = new Map(attempts.map((a) => [a.testId, a]));
  return Promise.all(
    rooms.map(async (room) => {
      const member = mine.find((m) => m.classId === room.id)!;
      return {
        face: await faceOf(room),
        joinedAs: member.name,
        tests: tests
          .filter((t) => t.classId === room.id && t.status === "set" && (t.closesAt > member.joinedAt || byTest.has(t.id)))
          .sort((a, b) => b.closesAt.localeCompare(a.closesAt))
          .map((t) => cardOf(t, byTest.get(t.id) ?? null, now)),
      };
    }),
  );
}

/** A set test in a class this student is in now, with their attempt; null for anything else. */
async function mySitting(profileId: string, testId: string): Promise<{ test: ClassTest; attempt: TestAttempt | null } | null> {
  const repo = classRepo();
  const test = await repo.getTest(testId);
  if (!test || test.status !== "set" || !(await repo.membershipsOf(profileId)).some((m) => m.classId === test.classId)) return null;
  return { test, attempt: await repo.getAttempt(testId, profileId) };
}

export interface ReviewQuestion {
  number: number;
  stem: string;
  media?: InlineMedia;
  yours: string | null;
  right: string;
  correct: boolean;
  explanation: string;
}

export interface TestPage {
  card: TestCard;
  className: string;
  /** Null until the test has closed. */
  review: ReviewQuestion[] | null;
}

export async function testPage(profileId: string, testId: string, now = Date.now()): Promise<TestPage | null> {
  const found = await mySitting(profileId, testId);
  const room = found && (await classRepo().getClass(found.test.classId));
  if (!found || !room) return null;
  const { test, attempt } = found;
  const done = attempt && testState(test, now) === "closed" ? finished(attempt, test, now) : null;
  return { card: cardOf(test, attempt, now), className: room.name, review: done ? reviewOf(done) : null };
}

function reviewOf(attempt: TestAttempt): ReviewQuestion[] {
  const byId = new Map(questionsFor(attempt.paper.map((p) => p.questionId)).map((q) => [q.id, q]));
  return attempt.paper.flatMap(({ questionId }, i) => {
    const q = byId.get(questionId);
    if (!q || attempt.marks?.[questionId] === undefined) return [];
    const words = (id: string | undefined) => q.options?.find((o) => o.id === id)?.text ?? null;
    return [{ number: i + 1, stem: q.stem, media: q.media, yours: words(attempt.answers[questionId]), right: words(q.correctOptionId) ?? "", correct: attempt.marks[questionId], explanation: q.explanation }];
  });
}

/* ------------------------------------------------ sitting it */

/** Starts this student's one attempt, or finds it already started. */
export async function startTest(profileId: string, testId: string, now = Date.now()): Promise<Outcome> {
  const found = await mySitting(profileId, testId);
  if (!found) return GONE;
  if (found.attempt) return { ok: true };
  const state = testState(found.test, now);
  if (state !== "open") return no(state === "scheduled" ? "This test hasn't opened yet." : "This test has closed.");
  await classRepo().insertAttempt({
    testId,
    classId: found.test.classId,
    profileId,
    paper: paperFor(questionsFor(found.test.questionIds).map(sourceOf), `${testId}:${profileId}`),
    startedAt: new Date(now).toISOString(),
    deadline: deadlineFor(found.test, now),
    answers: {},
    flagged: [],
  });
  return { ok: true };
}

/** A question as the exam screen may have it: its place on this paper and words to read. No bank ids, no key. */
export interface PaperQuestion {
  id: string;
  stem: string;
  options: Array<{ id: string; text: string }>;
  media?: InlineMedia;
}

export interface RunningPaper {
  title: string;
  subject: string;
  accent: string;
  questions: PaperQuestion[];
  deadline: string;
  serverNow: string;
  answers: Record<string, string>;
  flagged: string[];
}

/** The paper of an attempt that is still running; null when there is none (not started, handed in, out of time). */
export async function runningPaper(profileId: string, testId: string, now = Date.now()): Promise<RunningPaper | null> {
  const found = await mySitting(profileId, testId);
  if (!found?.attempt || !acceptsAnswers(found.attempt, found.test, now)) return null;
  const { attempt, test } = found;
  const byId = new Map(questionsFor(attempt.paper.map((p) => p.questionId)).map((q) => [q.id, q]));
  const questions = attempt.paper.flatMap((item, i): PaperQuestion[] => {
    const q = byId.get(item.questionId);
    if (!q) return [];
    return [{ id: placeId(i), stem: q.stem, media: q.media, options: item.options.map((id, at) => ({ id: letterAt(at), text: q.options?.find((o) => o.id === id)?.text ?? "" })) }];
  });
  const subject = getSubject(test.subjectId);
  return {
    title: test.title,
    subject: subject?.name ?? "",
    accent: subject?.accentColor ?? "",
    questions,
    deadline: new Date(attemptEnd(attempt, test)).toISOString(),
    serverNow: new Date(now).toISOString(),
    ...showAnswers(attempt),
  };
}

/** Autosave. `ended` tells the screen to stop: handed in from another tab, out of time, closed early, or no longer in the class. */
export async function saveAnswers(profileId: string, testId: string, answers: unknown, flagged: unknown, now = Date.now()): Promise<{ ok: boolean; ended?: boolean }> {
  const found = await mySitting(profileId, testId);
  if (!found?.attempt) return { ok: false, ended: true };
  return classRepo().changeAttempt<{ ok: boolean; ended?: boolean }>(testId, profileId, (current) => {
    if (!current || !acceptsAnswers(current, found.test, now)) return { result: { ok: false, ended: true } };
    return { result: { ok: true }, write: { ...current, ...readAnswers(current.paper, answers, flagged) } };
  });
}

/** Hands it in and marks it. Answers that arrive too late are ignored and the last autosave is marked. Says nothing about the mark. */
export async function handIn(profileId: string, testId: string, answers: unknown, flagged: unknown, now = Date.now()): Promise<{ ok: boolean }> {
  const found = await mySitting(profileId, testId);
  if (!found?.attempt) return { ok: false };
  return classRepo().changeAttempt<{ ok: boolean }>(testId, profileId, (current) => {
    if (!current) return { result: { ok: false } };
    if (current.submittedAt) return { result: { ok: true } };
    const taken = acceptsAnswers(current, found.test, now) ? { ...current, ...readAnswers(current.paper, answers, flagged) } : current;
    const end = Math.min(now, attemptEnd(current, found.test));
    const marks = markPaper(taken, answerKey(taken.paper.map((p) => p.questionId)));
    return { result: { ok: true }, write: { ...taken, submittedAt: new Date(end).toISOString(), marks } };
  });
}
