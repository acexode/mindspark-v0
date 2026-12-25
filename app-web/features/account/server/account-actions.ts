"use server";

import { revalidatePath } from "next/cache";
import { passwordError } from "@/lib/domain/auth/validation";
import { LIMITS, textProblem, tidy } from "@/lib/domain/classes/words";
import { adultAccess } from "@/lib/server/adults/access";
import { chooseOwnPassword, confirmPassword } from "@/lib/server/auth";
import { classRepo } from "@/lib/server/classes/store";
import { schoolsAvailable } from "@/lib/server/schools/available";
import { renameEverywhere } from "@/lib/server/schools/staff";

export interface AccountState {
  error?: string;
  field?: "name" | "school" | "current" | "password";
  saved?: boolean;
}

/** The name students, colleagues and children see. `school` only from someone who teaches classes of their own. */
export async function saveName(_previous: AccountState, form: FormData): Promise<AccountState> {
  const access = await adultAccess();
  if (!access.ok) return { error: access.message };
  const name = tidy(form.get("name"));
  const problem = textProblem(name, "Your name", LIMITS.teacherName);
  if (problem) return { error: problem, field: "name" };
  const typed = form.get("school");
  const school = typed === null ? access.adult.school : tidy(typed) || undefined;
  const wrong = school ? textProblem(school, "The school name", LIMITS.school) : null;
  if (wrong) return { error: wrong, field: "school" };
  await classRepo().putTeacher({ ...access.adult, name, school });
  if (schoolsAvailable()) await renameEverywhere(access.adult.id, name);
  revalidatePath("/", "layout");
  return { saved: true };
}

const CHECKS = {
  mismatch: "That isn't your password now.",
  locked: "Too many wrong tries. Wait 10 minutes, then try again.",
  "rate-limited": "That's a lot of tries. Wait a minute, then try again.",
} as const;

/** Signs every other browser out; this one stays. */
export async function changePassword(_previous: AccountState, form: FormData): Promise<AccountState> {
  const access = await adultAccess();
  if (!access.ok) return { error: access.message };
  const [current, next] = [String(form.get("current") ?? ""), String(form.get("password") ?? "")];
  const problem = passwordError(next, access.account.signInName);
  if (problem) return { error: problem, field: "password" };
  const check = await confirmPassword(current);
  if (check !== "ok") return { error: CHECKS[check], field: "current" };
  if (current === next) return { error: "That's the password you have now. Choose a new one.", field: "password" };
  return (await chooseOwnPassword(next)) ? { saved: true } : { error: "Something went wrong on our side. Please try again." };
}
