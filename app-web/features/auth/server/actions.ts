"use server";

import { redirect } from "next/navigation";
import {
  isAccountLevel,
  isAdultRole,
  normaliseEmail,
  normaliseUsername,
  signInKindFor,
  signInKindOf,
  validateSignUp,
  type SignInKind,
  type SignUpErrors,
} from "@/lib/domain/auth/validation";
import { consentRecord } from "@/lib/domain/privacy/consent";
import { mustAgree } from "@/lib/server/family/consent";
import { DEFAULT_STUDENT_PROFILE, type StudentProfile } from "@/lib/domain/student/types";
import { getPrivacyNotice } from "@/lib/content/legal";
import { confirmPath, isForAdults } from "@/lib/domain/invites/invite";
import { landingFor } from "@/lib/server/adults/landing";
import { keptInvite } from "@/lib/server/invites/keep";
import { accountForProfile, guestProfileId, isTaken, signIn, signOut, signUp as createAccount } from "@/lib/server/auth";
import { startingPage } from "@/lib/server/invites/start";
import { readProfileById, writeProfileById } from "@/lib/server/profile/store";

export interface AuthState {
  errors?: SignUpErrors & { form?: string };
  /** Echoed back so a failed submit does not clear what the student typed. The password is never echoed. */
  values?: { name?: string; username?: string; email?: string; level?: string; identifier?: string; method?: SignInKind };
}

const text = (data: FormData, key: string) => String(data.get(key) ?? "");

const BUSY = "Too many tries from this device. Wait a minute, then try again.";
const REFUSED = "Something went wrong on our side. Please try again.";

export async function signUp(_previous: AuthState, formData: FormData): Promise<AuthState> {
  const input = {
    name: text(formData, "name"),
    level: text(formData, "level"),
    username: text(formData, "username"),
    email: text(formData, "email"),
    password: text(formData, "password"),
    terms: formData.get("terms") === "on",
    guardian: formData.get("guardian") === "on",
  };
  const values = { name: input.name, username: input.username, email: input.email, level: input.level };
  const errors = validateSignUp(input);
  // An adult's account is made with what brought them: a school, an invitation to work at one, or a child.
  if (input.level === "teacher") errors.level = "Teachers join with an invitation from their school.";
  if (Object.keys(errors).length > 0 || !isAccountLevel(input.level)) return { errors, values };

  const kind = signInKindFor(input.level);
  const identifier = kind === "username" ? normaliseUsername(input.username) : normaliseEmail(input.email);
  const taken = kind === "username" ? { username: "That username is taken. Try adding a number or your initials." } : { email: "That email already has an account. Log in instead." };
  if (await isTaken(kind, identifier)) return { errors: taken, values };

  // Progress made as a guest on this browser carries over, unless that profile already belongs to someone.
  const adoptedId = await guestProfileId();
  const profileId = adoptedId ?? crypto.randomUUID();
  const base = (adoptedId ? await readProfileById(adoptedId) : null) ?? { ...DEFAULT_STUDENT_PROFILE };

  await writeProfileById(profileId, {
    ...base,
    preferredName: input.name.trim(),
    // Only a profile that has not been onboarded takes its level from sign-up; otherwise the student's real setup wins.
    ...(base.onboarded
      ? {}
      : { educationLevel: input.level, classLevel: input.level === "undergraduate" ? "Year1" : DEFAULT_STUDENT_PROFILE.classLevel }),
    consent: consentRecord(
      { level: input.level, agreedToNotice: input.terms, guardianAware: input.guardian },
      getPrivacyNotice().version,
      "signup",
      new Date(),
    ),
  });
  const outcome = await createAccount({ kind, identifier, name: input.name.trim(), password: input.password, profileId });
  if (!outcome.ok) {
    if (outcome.reason === "taken") return { errors: taken, values };
    return { errors: { form: outcome.reason === "rate-limited" ? BUSY : REFUSED }, values };
  }
  redirect(base.onboarded ? await startingPage() : "/onboarding");
}

export async function logIn(_previous: AuthState, formData: FormData): Promise<AuthState> {
  const method: SignInKind = text(formData, "method") === "email" ? "email" : "username";
  const identifier = text(formData, "identifier").trim();
  const password = text(formData, "password");
  const values = { identifier, method };
  const noun = identifier ? signInKindOf(identifier) : method;
  if (!identifier || !password) return { errors: { form: `Enter your ${noun} and password.` }, values };

  const outcome = await signIn(identifier, password);
  if (!outcome.ok) {
    // One message for "no such account" and "wrong password", so the form cannot be used to find out who has an account.
    const messages = {
      mismatch: `That ${noun} and password don't match.`,
      locked: "Too many wrong tries for this account. Wait 10 minutes, then try again.",
      "rate-limited": BUSY,
      refused: REFUSED,
    };
    return { errors: { form: messages[outcome.reason] }, values };
  }
  const account = await accountForProfile(outcome.profileId);
  if (account?.temporaryPassword) redirect("/new-password");
  // Adults have no profile to read: their own pages check they have agreed to the notice.
  if (account && isAdultRole(account.role)) {
    const invite = await keptInvite();
    redirect(invite && isForAdults(invite) ? confirmPath(invite) : await landingFor(account));
  }
  redirect(await afterSignIn(outcome.profileId, await readProfileById(outcome.profileId)));
}

/** Where a student goes after logging in: the privacy notice first if they haven't agreed to this version, then on. */
async function afterSignIn(profileId: string, profile: StudentProfile | null): Promise<string> {
  const next = profile?.onboarded ? "/home" : "/onboarding";
  if (await mustAgree(profileId, profile)) return `/privacy/agree?next=${next}`;
  return next === "/home" ? startingPage() : next;
}

export async function logOut(): Promise<void> {
  await signOut();
  redirect("/login");
}
