import "server-only";
import { randomInt } from "node:crypto";
import { getSubtopic } from "@/lib/content/loader";
import { MAX_QUESTIONS, MIN_QUESTIONS, pickQuestions, suggestedMinutes, swapQuestion } from "@/lib/domain/classes/build";
import { newClassCode } from "@/lib/domain/classes/code";
import { addForEveryone, addForSome, endedNow, staleProblem, waitingUntil, type Seen } from "@/lib/domain/classes/extra-time";
import { scheduleProblem, testState } from "@/lib/domain/classes/schedule";
import type { ClassRoom, ClassTest, Teacher } from "@/lib/domain/classes/types";
import { LIMITS, textProblem, tidy } from "@/lib/domain/classes/words";
import { classesFor, type EducationLevel } from "@/lib/domain/student/types";
import { seededRng } from "@/lib/domain/utme/random";
import { subjectChoices, testSubject } from "./bank";
import { countBeforeDeleting } from "./settle";
import { classRepo } from "./store";

/**
 * Everything a teacher can do. Each function takes the teacher's id from lib/server/classes/access.ts and finds the
 * class or test through it: one that belongs to somebody else is "not found", the same answer as one that never was.
 */
export type Outcome<T = object> = ({ ok: true } & T) | { ok: false; message: string };

export const MAX_CLASSES = 30;
export const MAX_TESTS = 100;

const NOT_FOUND = { ok: false, message: "That class or test can't be found." } as const;
const no = (message: string) => ({ ok: false, message }) as const;

export async function classFor(teacherId: string, classId: string): Promise<ClassRoom | null> {
  const room = await classRepo().getClass(classId);
  return room?.teacherId === teacherId ? room : null;
}

export async function testFor(teacherId: string, testId: string): Promise<{ room: ClassRoom; test: ClassTest } | null> {
  const test = await classRepo().getTest(testId);
  const room = test ? await classFor(teacherId, test.classId) : null;
  return test && room ? { room, test } : null;
}

export async function saveTeacher(teacher: Teacher, rawName: string, rawSchool: string): Promise<Outcome> {
  const name = tidy(rawName);
  const school = tidy(rawSchool);
  const problem = textProblem(name, "Your name", LIMITS.teacherName) ?? (school ? textProblem(school, "The school name", LIMITS.school) : null);
  if (problem) return no(problem);
  await classRepo().putTeacher({ ...teacher, name, school: school || undefined });
  return { ok: true };
}

/* ------------------------------------------------ classes */

export interface NewClass {
  name: string;
  level: EducationLevel;
  classLevel: string;
  subjectIds: string[];
}

export async function createClass(teacherId: string, input: NewClass): Promise<Outcome<{ id: string }>> {
  const name = tidy(input.name);
  const problem = textProblem(name, "The class name", LIMITS.className);
  if (problem) return no(problem);
  if (!(["secondary", "undergraduate"] as string[]).includes(input.level) || !(classesFor(input.level) as readonly string[]).includes(input.classLevel)) return no("Choose the class level.");
  const offered = new Set(subjectChoices(input.level, input.classLevel).map((s) => s.id));
  const subjectIds = [...new Set(input.subjectIds)].filter((id) => offered.has(id));
  if (subjectIds.length === 0) return no("Choose at least one subject you teach this class.");
  if ((await classRepo().classesOf(teacherId)).length >= MAX_CLASSES) return no(`You can have ${MAX_CLASSES} classes. Delete one you no longer teach first.`);

  const base = { id: crypto.randomUUID(), teacherId, joining: true, name, level: input.level, classLevel: input.classLevel, subjectIds, createdAt: new Date().toISOString() };
  for (let tries = 0; tries < 8; tries += 1) {
    if (await classRepo().insertClass({ ...base, code: newClassCode(randomInt) })) return { ok: true, id: base.id };
  }
  return no("We couldn't make a class code just now. Please try again.");
}

async function changeClass(teacherId: string, classId: string, change: (room: ClassRoom) => ClassRoom): Promise<Outcome> {
  if (!(await classFor(teacherId, classId))) return NOT_FOUND;
  return (await classRepo().updateClass(classId, change)) ? { ok: true } : no("That didn't work just now. Please try again.");
}

export async function renameClass(teacherId: string, classId: string, raw: string): Promise<Outcome> {
  const name = tidy(raw);
  const problem = textProblem(name, "The class name", LIMITS.className);
  return problem ? no(problem) : changeClass(teacherId, classId, (room) => ({ ...room, name }));
}

/** A new code. The old one stops working at once; students already in the class stay in it. */
export async function renewCode(teacherId: string, classId: string): Promise<Outcome> {
  for (let tries = 0; tries < 8; tries += 1) {
    const result = await changeClass(teacherId, classId, (room) => ({ ...room, code: newClassCode(randomInt) }));
    if (result.ok || result === NOT_FOUND) return result;
  }
  return no("We couldn't make a new code just now. Please try again.");
}

export function setJoining(teacherId: string, classId: string, joining: boolean): Promise<Outcome> {
  return changeClass(teacherId, classId, (room) => ({ ...room, joining }));
}

export async function removeMember(teacherId: string, classId: string, memberId: string): Promise<Outcome> {
  if (!(await classFor(teacherId, classId))) return NOT_FOUND;
  return (await classRepo().removeMember(classId, { memberId })) ? { ok: true } : no("That student is no longer in the class.");
}

export async function deleteClass(teacherId: string, classId: string): Promise<Outcome> {
  if (!(await classFor(teacherId, classId))) return NOT_FOUND;
  await countBeforeDeleting(await classRepo().testsOf([classId]));
  await classRepo().removeClass(classId);
  return { ok: true };
}

/* ------------------------------------------------ tests */

export interface NewTest {
  title: string;
  subjectId: string;
  subtopicIds: string[];
  count: number;
}

const seenIn = async (classId: string, but?: string) =>
  new Set((await classRepo().testsOf([classId])).filter((t) => t.id !== but && t.status === "set").flatMap((t) => t.questionIds));

/** Makes a draft with its questions chosen, for the teacher to look through. Students see nothing yet. */
export async function createTest(teacherId: string, classId: string, input: NewTest, now = Date.now()): Promise<Outcome<{ id: string }>> {
  const room = await classFor(teacherId, classId);
  if (!room) return NOT_FOUND;
  const subject = room.subjectIds.includes(input.subjectId) ? testSubject(input.subjectId, room.classLevel) : null;
  if (!subject) return no("Choose one of this class's subjects.");
  const wanted = new Set(input.subtopicIds);
  const subtopicIds = subject.subject.topics.flatMap((t) => t.subtopics.map((s) => s.id)).filter((id) => wanted.has(id));
  if (subtopicIds.length === 0) return no("Choose at least one topic to test.");
  if (!Number.isInteger(input.count) || input.count < MIN_QUESTIONS || input.count > MAX_QUESTIONS) return no(`Choose from ${MIN_QUESTIONS} to ${MAX_QUESTIONS} questions.`);
  const title = tidy(input.title);
  const problem = textProblem(title, "The test title", LIMITS.testTitle);
  if (problem) return no(problem);
  if ((await classRepo().testsOf([classId])).length >= MAX_TESTS) return no(`This class has ${MAX_TESTS} tests. Delete an old one first.`);

  const id = crypto.randomUUID();
  const inScope = subject.pool.filter((q) => wanted.has(q.subtopicId));
  const questionIds = pickQuestions({ pool: inScope, subtopicIds, count: input.count, seen: await seenIn(classId), rng: seededRng(id) });
  if (questionIds.length < input.count) {
    return no(`There are only ${questionIds.length} different questions on what you chose. Ask for fewer, or add another topic.`);
  }
  await classRepo().insertTest({
    id,
    classId,
    title,
    subjectId: input.subjectId,
    subtopicIds,
    questionIds,
    replaced: [],
    status: "draft",
    minutes: suggestedMinutes(input.count),
    opensAt: new Date(now).toISOString(),
    closesAt: new Date(now).toISOString(),
    createdAt: new Date(now).toISOString(),
  });
  return { ok: true, id };
}

/** Changes a test under its lock; `fn` returns the new test or why not. */
async function changeTest(teacherId: string, testId: string, fn: (test: ClassTest) => ClassTest | string): Promise<Outcome> {
  if (!(await testFor(teacherId, testId))) return NOT_FOUND;
  return classRepo().changeTest<Outcome>(testId, (test) => {
    if (!test) return { result: NOT_FOUND };
    const next = fn(test);
    return typeof next === "string" ? { result: no(next) } : { result: { ok: true }, write: next };
  });
}

/** Swaps one question of a draft for another on the same subtopic. */
export async function swapTestQuestion(teacherId: string, testId: string, questionId: string): Promise<Outcome> {
  const found = await testFor(teacherId, testId);
  const subject = found && testSubject(found.test.subjectId, found.room.classLevel);
  if (!found || !subject) return NOT_FOUND;
  const seen = await seenIn(found.room.id, testId);
  return changeTest(teacherId, testId, (test) => {
    if (test.status !== "draft") return "Questions can't change once a test is set.";
    if (!test.questionIds.includes(questionId)) return "That question has already been swapped.";
    const next = swapQuestion({ pool: subject.pool, questionIds: test.questionIds, replaced: test.replaced, id: questionId, seen, rng: Math.random });
    if (!next) return `There are no more questions on ${getSubtopic(subject.pool.find((q) => q.id === questionId)?.subtopicId ?? "")?.subtopic.name ?? "this subtopic"}.`;
    return { ...test, questionIds: test.questionIds.map((id) => (id === questionId ? next : id)), replaced: [...test.replaced, questionId] };
  });
}

export interface Schedule {
  minutes: number;
  /** Null: as soon as it is set. */
  opensAt: number | null;
  closesAt: number;
}

export async function setTest(teacherId: string, testId: string, { minutes, opensAt, closesAt }: Schedule, now = Date.now()): Promise<Outcome> {
  const start = opensAt ?? now;
  const problem = scheduleProblem({ minutes, opensAt: start, closesAt }, now);
  if (problem) return no(problem);
  return changeTest(teacherId, testId, (test) =>
    test.status === "draft"
      ? { ...test, status: "set", minutes, opensAt: new Date(Math.max(now, start)).toISOString(), closesAt: new Date(closesAt).toISOString() }
      : "This test is already set.",
  );
}

/** Takes a test that has not opened yet back, to change its questions or times. */
export function unsetTest(teacherId: string, testId: string, now = Date.now()): Promise<Outcome> {
  return changeTest(teacherId, testId, (test) => (testState(test, now) === "scheduled" ? { ...test, status: "draft" } : "This test has opened, so it can't be changed."));
}

/** Ends an open test early, or the extra time a closed one is waiting for. Whatever students have saved is what counts. */
export function closeTestNow(teacherId: string, testId: string, now = Date.now()): Promise<Outcome> {
  return changeTest(teacherId, testId, (test) => (testState(test, now) === "open" || waitingUntil(test, now) ? endedNow(test, now) : "This test isn't open."));
}

export interface MoreTime {
  /** Class members' ids, or everyone. */
  to: "everyone" | string[];
  minutes: number;
  seen: Seen;
}

export type MoreTimeResult = { ok: true; said: string } | { ok: false; message: string; stale?: true };

/** Adds time under the test's lock. `said` is what happened, in words; `stale` asks the screen to draw itself again first. */
export async function addTime(teacherId: string, testId: string, { to, minutes, seen }: MoreTime, now = Date.now()): Promise<MoreTimeResult> {
  const found = await testFor(teacherId, testId);
  if (!found) return NOT_FOUND;
  const members = to === "everyone" ? [] : (await classRepo().membersOf([found.room.id])).filter((m) => to.includes(m.id));
  const names = (ids: string[]) => members.filter((m) => ids.includes(m.profileId)).map((m) => m.name).join(", ");
  return classRepo().changeSittings<MoreTimeResult>(testId, (test, attempts) => {
    if (!test) return { result: NOT_FOUND };
    const stale = staleProblem(test, seen, now);
    if (stale) return { result: { ...no(stale), stale: true } };
    if (to === "everyone") {
      const next = addForEveryone(test, attempts, minutes, now);
      if (typeof next === "string") return { result: no(next) };
      return { result: { ok: true, said: `${minutes} minutes added for everyone.` }, ...next };
    }
    const next = addForSome(test, attempts, members.map((m) => m.profileId), minutes, now);
    if (typeof next === "string") return { result: no(next) };
    const left = next.skipped.length > 0 ? ` Nothing was added for ${names(next.skipped)}, who had handed it in or already had the most.` : "";
    return { result: { ok: true, said: `${minutes} more minutes for ${names(next.given)}.${left}` }, test: next.test, attempts: next.attempts };
  });
}

export async function deleteTest(teacherId: string, testId: string): Promise<Outcome<{ classId: string }>> {
  const found = await testFor(teacherId, testId);
  if (!found) return NOT_FOUND;
  await countBeforeDeleting([found.test]);
  await classRepo().removeTest(testId);
  return { ok: true, classId: found.room.id };
}
