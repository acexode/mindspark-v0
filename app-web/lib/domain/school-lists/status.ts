import type { SchoolStudent } from "@/lib/domain/schools/types";

/** Where one name on a class list has got to with their account. */
export type LoginState =
  /** Nobody has made them one yet. */
  | "none"
  /** Made by the school, slip not used yet. A new slip can be printed. */
  | "waiting"
  /** Made by the school and in use. */
  | "in"
  /** In use before, and given a new one-time password they haven't used yet. */
  | "reset"
  /** Their own account, linked. The school can never reset it. */
  | "own";

export const LOGIN_WORDS: Record<LoginState, string> = { none: "No log-in yet", waiting: "Hasn't logged in", in: "Logged in", reset: "New password given", own: "Uses their own account" };

export interface AccountFacts {
  temporaryPassword: boolean;
  /** They have been in at least once. */
  used: boolean;
}

export function loginState(student: Pick<SchoolStudent, "profileId" | "madeBySchool">, account: AccountFacts | undefined): LoginState {
  // A place set aside whose account was never finished counts as none: making log-ins again picks it up.
  if (!student.profileId || !account) return "none";
  if (!student.madeBySchool) return "own";
  if (!account.used) return "waiting";
  return account.temporaryPassword ? "reset" : "in";
}

/** A slip can be printed: a first account, or a new password for one never used. */
export const canHaveSlip = (state: LoginState): boolean => state === "none" || state === "waiting";
/** Someone has it in use, so a new password is a reset: they are signed out, told, and it is recorded. */
export const canReset = (state: LoginState): boolean => state === "in" || state === "reset";
