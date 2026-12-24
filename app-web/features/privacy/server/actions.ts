"use server";

import { redirect } from "next/navigation";
import { getPrivacyNotice } from "@/lib/content/legal";
import { CONSENT_MESSAGES, consentErrors, consentRecord, safeNextPath, type ConsentErrors } from "@/lib/domain/privacy/consent";
import { confirmPath, isForAdults } from "@/lib/domain/invites/invite";
import { confirmPassword, currentAccount, currentProfileId, signOut } from "@/lib/server/auth";
import { isAdultRole } from "@/lib/domain/auth/validation";
import { adultRecord } from "@/lib/server/adults/access";
import { classRepo } from "@/lib/server/classes/store";
import { deleteEverything } from "@/lib/server/erasure";
import { landingFor } from "@/lib/server/adults/landing";
import { parentHasAgreed } from "@/lib/server/family/consent";
import { keptInvite } from "@/lib/server/invites/keep";
import { toAgree } from "@/lib/server/school-lists/join";
import { startingPage } from "@/lib/server/invites/start";
import { schoolsAvailable } from "@/lib/server/schools/available";
import { leaveSchools } from "@/lib/server/schools/staff";
import { readProfile, updateProfile } from "@/lib/server/profile/store";

export interface AgreeState {
  errors?: ConsentErrors;
}

/** An existing account agrees to the current privacy notice (asked once, after signing in). */
export async function agreeToNotice(_previous: AgreeState, formData: FormData): Promise<AgreeState> {
  const account = await currentAccount();
  if (!account) redirect("/login");
  if (isAdultRole(account.role)) {
    if (formData.get("notice") !== "on") return { errors: { notice: CONSENT_MESSAGES.notice } };
    await classRepo().putTeacher({ ...(await adultRecord(account)), consent: { at: new Date().toISOString(), noticeVersion: getPrivacyNotice().version } });
    // Someone on their way through an invitation goes back to it.
    const invite = await keptInvite();
    redirect(invite && isForAdults(invite) ? confirmPath(invite) : await landingFor(account));
  }
  const profile = await readProfile();
  const level = profile?.educationLevel ?? "secondary";
  const input = { level, agreedToNotice: formData.get("notice") === "on", guardianAware: formData.get("guardian") === "on", parentAgreed: level === "secondary" && (await parentHasAgreed(account.profileId)) };
  const errors = consentErrors(input);
  if (Object.keys(errors).length > 0) return { errors };
  const consent = consentRecord(input, getPrivacyNotice().version, "interstitial", new Date());
  await updateProfile((current) => ({ ...current, consent }));
  const next = safeNextPath(formData.get("next"));
  const start = next === "/home" ? await startingPage() : next;
  // An account a school made goes on to what its staff can see, once. An invitation they came with goes first.
  redirect(start === "/home" && (await toAgree(account.profileId)).length > 0 ? "/my-school/agree" : start);
}

export interface DeleteState {
  error?: string;
  field?: "password" | "understand";
}

const MESSAGES = {
  understand: "Tick the box to show you understand this can't be undone.",
  password: "Type your password to confirm it's you.",
  mismatch: "That password isn't right. Nothing has been deleted.",
  locked: "Too many wrong tries. Wait 10 minutes, then try again. Nothing has been deleted.",
  "rate-limited": "Too many tries from this device. Wait a minute, then try again. Nothing has been deleted.",
  failed:
    "Something went wrong part of the way through, so your account was kept. Log in and try again, or ask whoever runs Mindspark for your school.",
  nothing: "There's nothing to delete on this device.",
} as const;

/**
 * Deletes a student's or a teacher's account and everything in it, in every store (lib/server/erasure). An account must retype its
 * password; a guest ticks the same "I understand" box. The browser is signed out first, so nothing it sends while the
 * deletion runs can write under the old id again; the account itself goes last, so a failure leaves a way back in.
 */
export async function deleteMyAccount(_previous: DeleteState, formData: FormData): Promise<DeleteState> {
  if (formData.get("understand") !== "on") return { error: MESSAGES.understand, field: "understand" };
  const account = await currentAccount();
  const profileId = account?.profileId ?? (await currentProfileId());
  if (!profileId) return { error: MESSAGES.nothing };

  if (account) {
    const password = String(formData.get("password") ?? "");
    if (!password) return { error: MESSAGES.password, field: "password" };
    const check = await confirmPassword(password);
    if (check !== "ok") return { error: MESSAGES[check], field: check === "mismatch" ? "password" : undefined };
  }

  // A school must never be left with no administrator, and its classes pass on before the account goes.
  if (account && isAdultRole(account.role) && schoolsAvailable()) {
    const left = await leaveSchools(profileId);
    if (!left.ok) return { error: left.message };
  }

  await signOut();
  try {
    await deleteEverything(profileId);
  } catch (error) {
    console.error("[privacy] a deletion did not finish:", error instanceof Error ? error.message : String(error));
    return { error: MESSAGES.failed };
  }
  if (account && isAdultRole(account.role)) redirect("/account-deleted?adult=1");
  redirect(account ? "/account-deleted" : "/account-deleted?guest=1");
}
