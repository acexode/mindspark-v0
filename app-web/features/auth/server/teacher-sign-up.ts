import "server-only";
import { redirect } from "next/navigation";
import { getPrivacyNotice } from "@/lib/content/legal";
import { normaliseEmail, normaliseUsername, signInKindOf, validateTeacherSignUp } from "@/lib/domain/auth/validation";
import { tidy } from "@/lib/domain/classes/words";
import { isTaken, signUp as createAccount } from "@/lib/server/auth";
import { classRepo } from "@/lib/server/classes/store";
import type { AuthState } from "./actions";

const MESSAGES = {
  "rate-limited": "Too many tries from this device. Wait a minute, then try again.",
  refused: "Something went wrong on our side. Please try again.",
} as const;

/**
 * The teacher half of the sign-up form: an account with the role "teacher" and a short record of who they are. No
 * student profile is made, and a guest's progress on this browser is left alone rather than taken over.
 */
export async function teacherSignUp(formData: FormData): Promise<AuthState> {
  const text = (key: string) => String(formData.get(key) ?? "");
  const input = { name: text("name"), school: text("school"), identifier: text("identifier"), password: text("password"), terms: formData.get("terms") === "on" };
  const values = { name: input.name, school: input.school, identifier: input.identifier, level: "teacher" };
  const errors = validateTeacherSignUp(input);
  if (Object.keys(errors).length > 0) return { errors, values };

  const kind = signInKindOf(input.identifier);
  const identifier = kind === "username" ? normaliseUsername(input.identifier) : normaliseEmail(input.identifier);
  const taken: AuthState = { errors: { identifier: kind === "username" ? "That username is taken. Try adding a number or your initials." : "That email already has an account. Log in instead." }, values };
  if (await isTaken(kind, identifier)) return taken;

  const profileId = crypto.randomUUID();
  const now = new Date().toISOString();
  const name = tidy(input.name);
  const school = tidy(input.school);
  await classRepo().putTeacher({ id: profileId, name, ...(school ? { school } : {}), consent: { at: now, noticeVersion: getPrivacyNotice().version }, createdAt: now });
  const outcome = await createAccount({ kind, identifier, name, password: input.password, profileId, role: "teacher" });
  if (!outcome.ok) {
    await classRepo().removeTeacher(profileId);
    return outcome.reason === "taken" ? taken : { errors: { form: MESSAGES[outcome.reason === "rate-limited" ? "rate-limited" : "refused"] }, values };
  }
  redirect("/teach");
}
