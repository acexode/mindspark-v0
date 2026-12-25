"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { classStudentAccess } from "@/lib/server/classes/access";
import { dropInvite } from "@/lib/server/invites/keep";
import type { Outcome } from "@/lib/server/school-lists/access";
import * as school from "@/lib/server/school-lists/join";
import { schoolsAvailable } from "@/lib/server/schools/available";
import { markSeen } from "@/lib/server/schools/log";

/** A student and their school. The profile is always the signed-in student's own. */
export interface JoinState {
  error?: string;
}

const text = (form: FormData, key: string) => String(form.get(key) ?? "").slice(0, 200);
const TICK = "Tick the box to say you agree. If you'd rather not, nothing changes.";

export async function joinMySchool(_previous: JoinState, form: FormData): Promise<JoinState> {
  const access = await classStudentAccess();
  if (!access.ok) return { error: access.message };
  if (form.get("agree") !== "on") return { error: TICK };
  const done = await school.joinSchool(access.profileId, access.profile, text(form, "code"));
  if (!done.ok) return { error: done.message };
  await dropInvite();
  revalidatePath("/", "layout");
  redirect("/profile/who-can-see?joined=1");
}

export async function agreeToSchool(_previous: JoinState, form: FormData): Promise<JoinState> {
  const access = await classStudentAccess();
  if (!access.ok) return { error: access.message };
  if (form.get("agree") !== "on") return { error: TICK };
  const done = await school.agreeToSchool(access.profileId, text(form, "school"), text(form, "name"));
  if (!done.ok) return { error: done.message };
  revalidatePath("/", "layout");
  redirect("/home");
}

export async function takeBackAgreement(schoolId: string): Promise<Outcome> {
  const access = await classStudentAccess();
  if (!access.ok) return { ok: false, message: access.message };
  const done = await school.takeBackAgreement(access.profileId, String(schoolId));
  if (done.ok) revalidatePath("/", "layout");
  return done;
}

export async function newsSeen(): Promise<void> {
  const access = await classStudentAccess();
  if (!access.ok || !schoolsAvailable()) return;
  await markSeen(access.profileId);
  revalidatePath("/", "layout");
}
