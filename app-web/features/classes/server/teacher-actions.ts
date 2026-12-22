"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { fromLagosField } from "@/lib/domain/classes/schedule";
import { teacherAccess } from "@/lib/server/classes/access";
import { subjectChoices, type SubjectChoice } from "@/lib/server/classes/bank";
import { classFor } from "@/lib/server/classes/teacher";
import * as teacher from "@/lib/server/classes/teacher";
import { testProgress, type LiveRow } from "@/lib/server/classes/results";
import { classRepo } from "@/lib/server/classes/store";
import { testState, type TestState } from "@/lib/domain/classes/schedule";
import { classesFor } from "@/lib/domain/student/types";

/**
 * Everything a teacher's screens can ask for. Each checks the role first and passes on only the teacher's own id, so a
 * class or test that is not theirs is simply not found (lib/server/classes/teacher.ts).
 */
export interface FormState {
  error?: string;
}
export type ActionResult = { ok: true } | { ok: false; message: string };

/** Values from a browser may be anything at all; these make them what they should be. */
const str = (value: unknown) => (typeof value === "string" ? value : "");
const strings = (value: unknown) => (Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : []);

function refresh<T extends teacher.Outcome>(result: T): T {
  if (result.ok) revalidatePath("/teach", "layout");
  return result;
}

/** The subjects with enough reviewed questions for a class at this level. */
export async function subjectsForLevel(level: unknown, classLevel: unknown): Promise<SubjectChoice[]> {
  if (!(await teacherAccess()).ok || (level !== "secondary" && level !== "undergraduate")) return [];
  return (classesFor(level) as readonly string[]).includes(str(classLevel)) ? subjectChoices(level, str(classLevel)) : [];
}

export async function createClass(_previous: FormState, form: FormData): Promise<FormState> {
  const access = await teacherAccess();
  if (!access.ok) return { error: access.message };
  const classLevel = str(form.get("classLevel"));
  const made = await teacher.createClass(access.teacher.id, {
    name: str(form.get("name")),
    level: classLevel.startsWith("Year") ? "undergraduate" : "secondary",
    classLevel,
    subjectIds: strings(form.getAll("subject")),
  });
  if (!made.ok) return { error: made.message };
  revalidatePath("/teach", "layout");
  redirect(`/teach/classes/${made.id}`);
}

export async function renameClass(classId: string, name: string): Promise<ActionResult> {
  const access = await teacherAccess();
  return access.ok ? refresh(await teacher.renameClass(access.teacher.id, str(classId), str(name))) : access;
}

export async function renewCode(classId: string): Promise<ActionResult> {
  const access = await teacherAccess();
  return access.ok ? refresh(await teacher.renewCode(access.teacher.id, str(classId))) : access;
}

export async function setJoining(classId: string, joining: boolean): Promise<ActionResult> {
  const access = await teacherAccess();
  return access.ok ? refresh(await teacher.setJoining(access.teacher.id, str(classId), joining === true)) : access;
}

export async function removeMember(classId: string, memberId: string): Promise<ActionResult> {
  const access = await teacherAccess();
  return access.ok ? refresh(await teacher.removeMember(access.teacher.id, str(classId), str(memberId))) : access;
}

export async function deleteClass(classId: string): Promise<ActionResult> {
  const access = await teacherAccess();
  if (!access.ok) return access;
  const result = await teacher.deleteClass(access.teacher.id, str(classId));
  if (!result.ok) return result;
  revalidatePath("/teach", "layout");
  redirect("/teach");
}

/** How many are in, for the projector screen. A number only: names stay off the board. */
export async function memberCount(classId: string): Promise<number | null> {
  const access = await teacherAccess();
  if (!access.ok || !(await classFor(access.teacher.id, str(classId)))) return null;
  return (await classRepo().membersOf([classId])).length;
}

export async function createTest(classId: string, _previous: FormState, form: FormData): Promise<FormState> {
  const access = await teacherAccess();
  if (!access.ok) return { error: access.message };
  const made = await teacher.createTest(access.teacher.id, str(classId), {
    title: str(form.get("title")),
    subjectId: str(form.get("subject")),
    subtopicIds: strings(form.getAll("subtopic")),
    count: Number(form.get("count")),
  });
  if (!made.ok) return { error: made.message };
  revalidatePath("/teach", "layout");
  redirect(`/teach/classes/${classId}/tests/${made.id}`);
}

export async function swapQuestion(testId: string, questionId: string): Promise<ActionResult> {
  const access = await teacherAccess();
  return access.ok ? refresh(await teacher.swapTestQuestion(access.teacher.id, str(testId), str(questionId))) : access;
}

/** Sets a test. Times come as the fields show them, on a Nigerian clock; an empty opening time means now. */
export async function setTest(testId: string, when: { minutes: number; opensAt: string | null; closesAt: string }): Promise<ActionResult> {
  const access = await teacherAccess();
  if (!access.ok) return access;
  return refresh(
    await teacher.setTest(access.teacher.id, str(testId), {
      minutes: Number(when?.minutes),
      opensAt: when?.opensAt ? fromLagosField(str(when.opensAt)) : null,
      closesAt: fromLagosField(str(when?.closesAt)),
    }),
  );
}

export async function unsetTest(testId: string): Promise<ActionResult> {
  const access = await teacherAccess();
  return access.ok ? refresh(await teacher.unsetTest(access.teacher.id, str(testId))) : access;
}

export async function closeTestNow(testId: string): Promise<ActionResult> {
  const access = await teacherAccess();
  return access.ok ? refresh(await teacher.closeTestNow(access.teacher.id, str(testId))) : access;
}

export async function deleteTest(testId: string): Promise<ActionResult> {
  const access = await teacherAccess();
  if (!access.ok) return access;
  const result = await teacher.deleteTest(access.teacher.id, str(testId));
  if (!result.ok) return result;
  revalidatePath("/teach", "layout");
  redirect(`/teach/classes/${result.classId}`);
}

/** Who has started and who has handed in, while a test is open. No marks. */
export async function liveProgress(testId: string): Promise<{ state: TestState; rows: LiveRow[] } | null> {
  const access = await teacherAccess();
  const found = access.ok ? await teacher.testFor(access.teacher.id, str(testId)) : null;
  return found ? { state: testState(found.test, Date.now()), rows: await testProgress(found.test) } : null;
}
