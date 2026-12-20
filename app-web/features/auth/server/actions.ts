"use server";

import { redirect } from "next/navigation";
import { isAccountLevel, normaliseEmail, validateSignUp, type SignUpErrors } from "@/lib/domain/auth/validation";
import { DEFAULT_STUDENT_PROFILE } from "@/lib/domain/student/types";
import { accountForProfile, checkLogin, createAccount, findAccount } from "@/lib/server/accounts/store";
import { currentSessionId, endSession, readProfileById, startSession, writeProfileById } from "@/lib/server/profile/store";

export interface AuthState {
  errors?: SignUpErrors & { form?: string };
  /** Echoed back so a failed submit does not clear what the student typed. The password is never echoed. */
  values?: { name?: string; email?: string; level?: string };
}

const text = (data: FormData, key: string) => String(data.get(key) ?? "");

export async function signUp(_previous: AuthState, formData: FormData): Promise<AuthState> {
  const input = {
    name: text(formData, "name"),
    email: text(formData, "email"),
    password: text(formData, "password"),
    level: text(formData, "level"),
    terms: formData.get("terms") === "on",
  };
  const values = { name: input.name, email: input.email, level: input.level };
  const errors = validateSignUp(input);
  if (Object.keys(errors).length > 0) return { errors, values };

  const email = normaliseEmail(input.email);
  if (await findAccount(email)) return { errors: { email: "That email already has an account. Log in instead." }, values };
  if (!isAccountLevel(input.level)) return { errors: { level: "Choose how you study." }, values };

  // Progress made as a guest on this browser carries over, unless that profile already belongs to someone else.
  const existingId = await currentSessionId();
  const adoptedId = existingId && !(await accountForProfile(existingId)) ? existingId : null;
  const profileId = adoptedId ?? crypto.randomUUID();
  const base = (adoptedId ? await readProfileById(adoptedId) : null) ?? { ...DEFAULT_STUDENT_PROFILE };

  await writeProfileById(profileId, {
    ...base,
    preferredName: input.name.trim(),
    // Only a profile that has not been onboarded takes its level from sign-up; otherwise the student's real setup wins.
    ...(base.onboarded
      ? {}
      : { educationLevel: input.level, classLevel: input.level === "undergraduate" ? "Year1" : DEFAULT_STUDENT_PROFILE.classLevel }),
  });
  await createAccount({ email, name: input.name.trim(), password: input.password, profileId });
  await startSession(profileId);
  redirect(base.onboarded ? "/home" : "/onboarding");
}

const MAX_FAILURES = 5;
const LOCKOUT_MS = 10 * 60_000;
const failures = new Map<string, { count: number; first: number }>();

function lockedOut(email: string): boolean {
  const entry = failures.get(email);
  if (!entry) return false;
  if (Date.now() - entry.first > LOCKOUT_MS) {
    failures.delete(email);
    return false;
  }
  return entry.count >= MAX_FAILURES;
}

function recordFailure(email: string): void {
  const entry = failures.get(email);
  if (!entry || Date.now() - entry.first > LOCKOUT_MS) failures.set(email, { count: 1, first: Date.now() });
  else entry.count += 1;
}

export async function logIn(_previous: AuthState, formData: FormData): Promise<AuthState> {
  const email = normaliseEmail(text(formData, "email"));
  const password = text(formData, "password");
  const values = { email: text(formData, "email") };
  if (!email || !password) return { errors: { form: "Enter your email and password." }, values };

  if (lockedOut(email)) {
    return { errors: { form: "Too many attempts. Wait a few minutes and try again." }, values };
  }

  const account = await checkLogin(email, password);
  if (!account) {
    recordFailure(email);
    // One message for "no such account" and "wrong password", so the form cannot be used to find out who has an account.
    return { errors: { form: "That email and password do not match." }, values };
  }

  failures.delete(email);
  await startSession(account.profileId);
  redirect((await readProfileById(account.profileId))?.onboarded ? "/home" : "/onboarding");
}

export async function logOut(): Promise<void> {
  await endSession();
  redirect("/login");
}
