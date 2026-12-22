"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { readClassCode } from "@/lib/domain/classes/code";
import { classStudentAccess } from "@/lib/server/classes/access";
import * as sitting from "@/lib/server/classes/sitting";

/** A student's side of classes. Every action works on the signed-in student only; nothing takes a student's id. */
export interface JoinState {
  error?: string;
  code?: string;
  name?: string;
}

const str = (value: unknown) => (typeof value === "string" ? value : "");

/** Takes the typed code to the page that shows whose class it is, and what joining means. */
export async function findClass(_previous: JoinState, form: FormData): Promise<JoinState> {
  const typed = str(form.get("code")).slice(0, 20);
  const code = readClassCode(typed);
  if (!code) return { error: "A class code is six letters and numbers, like KHM 4R7. Check it and try again.", code: typed };
  redirect(`/classes/join?code=${code}`);
}

export async function joinClass(_previous: JoinState, form: FormData): Promise<JoinState> {
  const access = await classStudentAccess();
  if (!access.ok) return { error: access.message };
  const name = str(form.get("name"));
  const joined = await sitting.joinClass(access.profileId, str(form.get("code")), name, form.get("agree") === "on");
  if (!joined.ok) return { error: joined.message, name };
  revalidatePath("/classes", "layout");
  redirect(`/classes/${joined.classId}?joined=1`);
}

export async function leaveClass(classId: string): Promise<{ ok: false; message: string }> {
  const access = await classStudentAccess();
  if (!access.ok) return access;
  await sitting.leaveClass(access.profileId, str(classId));
  revalidatePath("/classes", "layout");
  redirect("/classes");
}

export async function startTest(testId: string): Promise<{ ok: false; message: string }> {
  const access = await classStudentAccess();
  if (!access.ok) return access;
  const started = await sitting.startTest(access.profileId, str(testId));
  if (!started.ok) return started;
  redirect(`/classes/tests/${testId}/sit`);
}

export async function saveTest(testId: string, answers: Record<string, string>, flagged: string[]): Promise<{ ok: boolean; ended?: boolean }> {
  const access = await classStudentAccess();
  return access.ok ? sitting.saveAnswers(access.profileId, str(testId), answers, flagged) : { ok: false, ended: true };
}

/** Replies only that it was handed in. The mark waits until the test has closed for everyone. */
export async function handInTest(testId: string, answers: Record<string, string>, flagged: string[]): Promise<{ ok: boolean }> {
  const access = await classStudentAccess();
  return access.ok ? sitting.handIn(access.profileId, str(testId), answers, flagged) : { ok: false };
}

/** Asked every so often during a test: has the teacher closed it early, or was it handed in from another tab? */
export async function testStillOpen(testId: string): Promise<boolean> {
  const access = await classStudentAccess();
  return access.ok && (await sitting.runningPaper(access.profileId, str(testId))) !== null;
}
