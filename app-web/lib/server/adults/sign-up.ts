import "server-only";
import { getPrivacyNotice } from "@/lib/content/legal";
import { HOME_COUNTRY } from "@/lib/content/countries";
import type { Adult } from "@/lib/domain/adults/types";
import { normaliseEmail, normaliseUsername, signInKindOf, validateTeacherSignUp } from "@/lib/domain/auth/validation";
import { tidy } from "@/lib/domain/classes/words";
import { isTaken, signUp } from "@/lib/server/auth";
import { classRepo } from "@/lib/server/classes/store";

export interface AdultSignUp {
  name: string;
  /** An email or a username: many parents have no email. */
  identifier: string;
  password: string;
  /** Ticked: has read the privacy notice (ConsentChecks level="adult"). */
  terms: boolean;
  country?: string;
}
export type AdultSignUpResult = { ok: true; adult: Adult } | { ok: false; errors: Record<string, string> };

/**
 * Makes an adult's account and signs this browser in to it. What brought them (a new school, an invitation, a child) is
 * the caller's to do next. No student profile is made, and a guest's progress on this browser is left alone.
 */
export async function signUpAdult(input: AdultSignUp): Promise<AdultSignUpResult> {
  const errors = validateTeacherSignUp({ ...input, school: "" }) as Record<string, string>;
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  const kind = signInKindOf(input.identifier);
  const identifier = kind === "username" ? normaliseUsername(input.identifier) : normaliseEmail(input.identifier);
  const taken: AdultSignUpResult = { ok: false, errors: { identifier: kind === "username" ? "That username is taken. Try adding a number or your initials." : "That email already has an account. Log in instead." } };
  if (await isTaken(kind, identifier)) return taken;

  const now = new Date().toISOString();
  const adult: Adult = { id: crypto.randomUUID(), name: tidy(input.name), country: input.country ?? HOME_COUNTRY, consent: { at: now, noticeVersion: getPrivacyNotice().version }, createdAt: now };
  await classRepo().putTeacher(adult);
  const outcome = await signUp({ kind, identifier, name: adult.name, password: input.password, profileId: adult.id, role: "adult" });
  if (outcome.ok) return { ok: true, adult };
  await classRepo().removeTeacher(adult.id);
  if (outcome.reason === "taken") return taken;
  return { ok: false, errors: { form: outcome.reason === "rate-limited" ? "Too many tries from this device. Wait a minute, then try again." : "Something went wrong on our side. Please try again." } };
}
