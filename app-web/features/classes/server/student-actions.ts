"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { readClassCode } from "@/lib/domain/classes/code";
import { classStudentAccess } from "@/lib/server/classes/access";
import * as membership from "@/lib/server/classes/membership";
import { dropInvite } from "@/lib/server/invites/keep";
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
  const joined = await membership.joinClass(access.profileId, str(form.get("code")), name, form.get("agree") === "on");
  if (!joined.ok) return { error: joined.message, name };
  await dropInvite();
  revalidatePath("/classes", "layout");
  redirect(`/classes/${joined.classId}?joined=1`);
}

export async function leaveClass(classId: string): Promise<{ ok: false; message: string }> {
  const access = await classStudentAccess();
  if (!access.ok) return access;
  const left = await membership.leaveClass(access.profileId, str(classId));
  if (!left.ok) return left;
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

/** The clock ran out on this screen. Comes back with more time if the teacher has added some. */
export async function testTimeUp(testId: string, answers: Record<string, string>, flagged: string[]): Promise<{ more: sitting.TestClock | null }> {
  const access = await classStudentAccess();
  return access.ok ? sitting.timeUp(access.profileId, str(testId), answers, flagged) : { more: null };
}

/** Asked every so often: has the teacher added time or closed it early, or was it handed in from another tab? */
export async function myTestTime(testId: string): Promise<{ clock: sitting.TestClock | null; canStart: boolean }> {
  const access = await classStudentAccess();
  return access.ok ? sitting.myTime(access.profileId, str(testId)) : { clock: null, canStart: false };
}
