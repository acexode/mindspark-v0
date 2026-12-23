import "server-only";
import { getSubject } from "@/lib/content/loader";
import type { InlineMedia } from "@/lib/content/schema";
import { letterAt, markPaper, paperFor, placeId, readAnswers, scoreOf, showAnswers } from "@/lib/domain/classes/paper";
import type { TestCard } from "@/lib/domain/classes/notice";
import { attemptStatus, extraOf, timeIsUp } from "@/lib/domain/classes/extra-time";
import { acceptsAnswers, attemptEnd, closesFor, deadlineFor, forStudent, resultsAt, testState } from "@/lib/domain/classes/schedule";
import type { ClassTest, TestAttempt } from "@/lib/domain/classes/types";
import { answerKey, questionsFor, sourceOf } from "./bank";
import { faceOf, type ClassFace } from "./membership";
import { finished } from "./settle";
import { classRepo } from "./store";
import type { Outcome } from "./teacher";

/**
 * A student's side of a class: sitting a test, seeing how it went. The id always comes from
 * lib/server/classes/access.ts. Nothing returned here holds another student, the class code, or (before a test closes) a
 * mark or a key.
 */
const no = (message: string) => ({ ok: false, message }) as const;
const GONE = no("This test isn't here any more. Ask your teacher.");

/* ------------------------------------------------ what a student sees */

const iso = (at: number) => new Date(at).toISOString();

function cardOf(classTest: ClassTest, attempt: TestAttempt | null, profileId: string, now: number): TestCard {
  const test = forStudent(classTest, profileId, Boolean(attempt?.submittedAt));
  const state = testState(test, now) as TestCard["state"];
  const status = attemptStatus(attempt, test, now);
  const over = status === "handed-in" || status === "cut-off";
  const ends = attempt ? attemptEnd(attempt, test) : closesFor(test, profileId);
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
    resultsAt: iso(resultsAt(test)),
    moreTimeUntil: extraOf(test).people[profileId] && !over && state === "open" ? iso(ends) : null,
    ranOut: status === "cut-off",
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
          .filter((t) => t.classId === room.id && t.status === "set" && (closesFor(t, profileId) > Date.parse(member.joinedAt) || byTest.has(t.id)))
          .sort((a, b) => b.closesAt.localeCompare(a.closesAt))
          .map((t) => cardOf(t, byTest.get(t.id) ?? null, profileId, now)),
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
  /** The option with its letter on this student's paper: some explanations name one. */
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
  const card = cardOf(test, attempt, profileId, now);
  const done = attempt && card.state === "closed" ? finished(attempt, test, now) : null;
  return { card, className: room.name, review: done ? reviewOf(done) : null };
}

function reviewOf(attempt: TestAttempt): ReviewQuestion[] {
  const byId = new Map(questionsFor(attempt.paper.map((p) => p.questionId)).map((q) => [q.id, q]));
  return attempt.paper.flatMap(({ questionId, options }, i) => {
    const q = byId.get(questionId);
    if (!q || attempt.marks?.[questionId] === undefined) return [];
    const words = (id: string | undefined) => {
      const option = q.options?.find((o) => o.id === id);
      return option ? `${letterAt(options.indexOf(option.id)).toUpperCase()}. ${option.text}` : null;
    };
    return [{ number: i + 1, stem: q.stem, media: q.media, yours: words(attempt.answers[questionId]), right: words(q.correctOptionId) ?? "", correct: attempt.marks[questionId], explanation: q.explanation }];
  });
}

/* ------------------------------------------------ sitting it */

/** Starts this student's one attempt, or finds it already started. */
export async function startTest(profileId: string, testId: string, now = Date.now()): Promise<Outcome> {
  const found = await mySitting(profileId, testId);
  if (!found) return GONE;
  if (found.attempt) return { ok: true };
  const paper = paperFor(questionsFor(found.test.questionIds).map(sourceOf), `${testId}:${profileId}`);
  return classRepo().startAttempt<Outcome>(testId, (current) => {
    if (!current) return { result: GONE };
    const test = forStudent(current, profileId, false);
    const state = testState(test, now);
    if (state !== "open") return { result: no(state === "scheduled" ? "This test hasn't opened yet." : "This test has closed.") };
    const given = extraOf(test).people[profileId]?.minutes;
    return {
      result: { ok: true },
      write: {
        testId,
        classId: test.classId,
        profileId,
        paper,
        startedAt: iso(now),
        deadline: deadlineFor(test, now),
        answers: {},
        flagged: [],
        ...(given ? { extraMinutes: given } : {}),
      },
    };
  });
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
  /** Time ran out on this student once, and their teacher let them carry on. */
  resumed: boolean;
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
    deadline: iso(attemptEnd(attempt, test)),
    serverNow: iso(now),
    resumed: Boolean(attempt.resumedAt),
    ...showAnswers(attempt),
  };
}

/** Autosave. `ended` tells the screen to stop: handed in from another tab, out of time, closed early, or no longer in the class. */
export async function saveAnswers(profileId: string, testId: string, answers: unknown, flagged: unknown, now = Date.now()): Promise<{ ok: boolean; ended?: boolean }> {
  const found = await mySitting(profileId, testId);
  if (!found?.attempt) return { ok: false, ended: true };
  return classRepo().changeAttempt<{ ok: boolean; ended?: boolean }>(testId, profileId, (current, test) => {
    if (!current || !test || !acceptsAnswers(current, test, now)) return { result: { ok: false, ended: true } };
    return { result: { ok: true }, write: { ...current, ...readAnswers(current.paper, answers, flagged) } };
  });
}

/** Marks what is there and ends the attempt. Answers that arrive too late are ignored and the last autosave is marked. */
function ended(current: TestAttempt, test: ClassTest, sent: unknown, flagged: unknown, by: "student" | "time", now: number): TestAttempt {
  const taken = acceptsAnswers(current, test, now) ? { ...current, ...readAnswers(current.paper, sent, flagged) } : current;
  const marks = markPaper(taken, answerKey(taken.paper.map((p) => p.questionId)));
  return { ...taken, endedBy: by, submittedAt: iso(Math.min(now, attemptEnd(current, test))), marks };
}

/** Hands it in because the student said so. Says nothing about the mark. */
export async function handIn(profileId: string, testId: string, answers: unknown, flagged: unknown, now = Date.now()): Promise<{ ok: boolean }> {
  if (!(await mySitting(profileId, testId))?.attempt) return { ok: false };
  return classRepo().changeAttempt<{ ok: boolean }>(testId, profileId, (current, test) => {
    if (!current || !test) return { result: { ok: false } };
    if (current.submittedAt) return { result: { ok: true } };
    return { result: { ok: true }, write: ended(current, test, answers, flagged, now >= attemptEnd(current, test) ? "time" : "student", now) };
  });
}

/** How long a student has, on the server's clock. */
export interface TestClock {
  deadline: string;
  serverNow: string;
}

/**
 * The browser's clock ran out. Usually that ends the attempt; but if the teacher has added time the browser had not heard
 * about, the answers are only saved and the new time comes back. Nobody is handed in by a clock that was out of date.
 */
export async function timeUp(profileId: string, testId: string, answers: unknown, flagged: unknown, now = Date.now()): Promise<{ more: TestClock | null }> {
  if (!(await mySitting(profileId, testId))?.attempt) return { more: null };
  return classRepo().changeAttempt<{ more: TestClock | null }>(testId, profileId, (current, test) => {
    if (!current || !test || current.submittedAt) return { result: { more: null } };
    if (timeIsUp(current, test, now)) return { result: { more: null }, write: ended(current, test, answers, flagged, "time", now) };
    return { result: { more: { deadline: iso(attemptEnd(current, test)), serverNow: iso(now) } }, write: { ...current, ...readAnswers(current.paper, answers, flagged) } };
  });
}

/** What a waiting or working screen asks every so often: the clock as it is now, whether there is something to start, or neither. */
export async function myTime(profileId: string, testId: string, now = Date.now()): Promise<{ clock: TestClock | null; canStart: boolean }> {
  const found = await mySitting(profileId, testId);
  if (!found) return { clock: null, canStart: false };
  const { test, attempt } = found;
  if (!attempt) return { clock: null, canStart: testState(forStudent(test, profileId, false), now) === "open" };
  return { clock: acceptsAnswers(attempt, test, now) ? { deadline: iso(attemptEnd(attempt, test)), serverNow: iso(now) } : null, canStart: false };
}
