"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { firstNameOf } from "@/lib/domain/family/words";
import { adultAccess, parentAccess } from "@/lib/server/adults/access";
import { confirmPassword } from "@/lib/server/auth";
import { deleteChild, giveConsent, mayCare, newChildPassword, NOT_YOURS_TO_DO } from "@/lib/server/family/care";
import { acceptFamilyCode, leaveChild } from "@/lib/server/family/link";
import { makeChild, type NewChildErrors } from "@/lib/server/family/make-child";
import { dropInvite } from "@/lib/server/invites/keep";
import { schoolsAvailable } from "@/lib/server/schools/available";

const text = (form: FormData, key: string, max = 200) => String(form.get(key) ?? "").slice(0, max);
const idFrom = (value: unknown) => (typeof value === "string" ? value.slice(0, 100) : "");
const GONE = "That page can't be found.";

export interface AcceptState {
  error?: string;
  /** The box that wasn't ticked, when that is all that's wrong. */
  tick?: string;
}

export async function acceptCode(_previous: AcceptState, form: FormData): Promise<AcceptState> {
  const access = await adultAccess();
  if (!access.ok) return { error: access.message };
  if (!schoolsAvailable()) return { error: GONE };
  const outcome = await acceptFamilyCode(access.adult, text(form, "code", 40), form.get("agree") === "on");
  if (!outcome.ok) return outcome.tick ? { tick: outcome.message } : { error: outcome.message };
  await dropInvite();
  revalidatePath("/family", "layout");
  redirect(`/family/${outcome.childId}`);
}

export interface AddChildState {
  errors?: NewChildErrors;
  values?: { name: string; classId: string; username: string; way: "together" | "one-time"; subjectIds: string[] };
  made?: { childId: string; name: string; username: string; oneTime: string | null };
}

export async function addChild(_previous: AddChildState, form: FormData): Promise<AddChildState> {
  const access = await adultAccess();
  if (!access.ok) return { errors: { form: access.message } };
  if (!schoolsAvailable()) return { errors: { form: GONE } };
  const values = {
    name: text(form, "name"),
    classId: text(form, "classId", 40),
    username: text(form, "username"),
    way: form.get("way") === "one-time" ? ("one-time" as const) : ("together" as const),
    subjectIds: form.getAll("subject").slice(0, 60).map(String),
  };
  const outcome = await makeChild(access.adult, { ...values, password: text(form, "password", 1_000), agree: form.get("agree") === "on" });
  if (!outcome.ok) return { errors: outcome.errors, values };
  revalidatePath("/family", "layout");
  return { made: { childId: outcome.childId, name: outcome.name, username: outcome.username, oneTime: outcome.oneTime } };
}

export async function agreeFor(_previous: AcceptState, form: FormData): Promise<AcceptState> {
  const access = await parentAccess(idFrom(form.get("child")));
  if (!access.ok) return { error: access.message };
  if (!mayCare(access)) return { error: NOT_YOURS_TO_DO };
  if (form.get("agree") !== "on") return { tick: "Read the privacy notice and tick the box to continue." };
  await giveConsent(access);
  revalidatePath("/family", "layout");
  return {};
}

export type NewPasswordResult = { ok: true; password: string } | { ok: false; message: string };

export async function resetChildPassword(childId: string): Promise<NewPasswordResult> {
  const access = await parentAccess(idFrom(childId));
  if (!access.ok) return { ok: false, message: access.message };
  if (!mayCare(access)) return { ok: false, message: NOT_YOURS_TO_DO };
  const password = await newChildPassword(access);
  if (!password) return { ok: false, message: "That's a lot of new passwords. Wait a minute, then try again." };
  revalidatePath("/family", "layout");
  return { ok: true, password };
}

export interface DeleteChildState {
  error?: string;
  field?: "password" | "understand";
}

const DELETE_MESSAGES = {
  understand: "Tick the box to show you understand this can't be undone.",
  password: "Type your own password to confirm it's you.",
  mismatch: "That password isn't right. Nothing has been deleted.",
  locked: "Too many wrong tries. Wait 10 minutes, then try again. Nothing has been deleted.",
  "rate-limited": "Too many tries from this device. Wait a minute, then try again. Nothing has been deleted.",
  failed: "Something went wrong part of the way through, so the account was kept. Please try again.",
} as const;

export async function deleteChildAccount(_previous: DeleteChildState, form: FormData): Promise<DeleteChildState> {
  const access = await parentAccess(idFrom(form.get("child")));
  if (!access.ok) return { error: access.message };
  if (!mayCare(access)) return { error: NOT_YOURS_TO_DO };
  if (form.get("understand") !== "on") return { error: DELETE_MESSAGES.understand, field: "understand" };
  const password = text(form, "password", 1_000);
  if (!password) return { error: DELETE_MESSAGES.password, field: "password" };
  const check = await confirmPassword(password);
  if (check !== "ok") return { error: DELETE_MESSAGES[check], field: check === "mismatch" ? "password" : undefined };
  try {
    await deleteChild(access);
  } catch (error) {
    console.error("[family] a deletion did not finish:", error instanceof Error ? error.message : String(error));
    return { error: DELETE_MESSAGES.failed };
  }
  revalidatePath("/family", "layout");
  redirect("/family?deleted=1");
}

export async function unlinkChild(childId: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const access = await parentAccess(idFrom(childId));
  if (!access.ok) return { ok: false, message: access.message };
  if (!(await leaveChild(access.adult, access.child.id))) return { ok: false, message: `You aren't linked to ${firstNameOf(access.child.profile.preferredName)} any more.` };
  revalidatePath("/family", "layout");
  redirect("/family?unlinked=1");
}
