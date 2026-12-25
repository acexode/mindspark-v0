import "server-only";
import { randomInt } from "node:crypto";
import { filterSubjectForClass, usuallyTaken } from "@/lib/content/class-visibility";
import { getCountry } from "@/lib/content/countries";
import { getPrivacyNotice } from "@/lib/content/legal";
import { getSubjects } from "@/lib/content/loader";
import type { Adult } from "@/lib/domain/adults/types";
import { signInAttemptKey } from "@/lib/domain/auth/rate-limit";
import { normaliseUsername, passwordError, usernameError } from "@/lib/domain/auth/validation";
import { LIMITS, textProblem, tidy } from "@/lib/domain/classes/words";
import { newOneTimePassword } from "@/lib/domain/family/one-time-password";
import { firstNameOf } from "@/lib/domain/family/words";
import { DEFAULT_STUDENT_PROFILE, type StudentProfile } from "@/lib/domain/student/types";
import { childrenOf, linkGuardian } from "@/lib/server/adults/guardians";
import { createAccountFor, isTaken } from "@/lib/server/auth";
import { allowSignInAttempt } from "@/lib/server/auth/attempt-store";
import { inTransaction } from "@/lib/server/db/client";
import { writeProfileById } from "@/lib/server/profile/store";
import { record } from "@/lib/server/schools/log";

/** A parent makes their child's account. For children at school only: a university student makes their own and links it. */
export const MAX_CHILDREN = 10;

export interface NewChild {
  name: string;
  classId: string;
  username: string;
  /** "together": chosen with the child, and kept. "one-time": we make one, and the child changes it at the first log-in. */
  way: "together" | "one-time";
  password: string;
  subjectIds: string[];
  /** The parent agrees to the privacy notice for the child. */
  agree: boolean;
}
export type NewChildErrors = Partial<Record<"name" | "classId" | "username" | "password" | "subjects" | "agree" | "form", string>>;
export type NewChildResult = { ok: true; childId: string; name: string; username: string; oneTime: string | null } | { ok: false; errors: NewChildErrors };

export interface ClassChoice {
  id: string;
  name: string;
  /** `usual`: ticked to begin with. */
  subjects: Array<{ id: string; name: string; usual: boolean }>;
}

/** The country's classes, each with the subjects Mindspark has lessons in for it. */
export function classChoices(country?: string): ClassChoice[] {
  const secondary = getSubjects("secondary");
  return getCountry(country).classes.map(({ id, name }) => ({
    id,
    name,
    subjects: secondary.filter((s) => filterSubjectForClass(s, id).topics.length > 0).map((s) => ({ id: s.id, name: s.name, usual: usuallyTaken(s, id) })),
  }));
}

export const oneTimePassword = () => newOneTimePassword((n) => randomInt(n));

/** The youngest two classes are the youngest age range the app knows. A guess the student can change, used for nothing private. */
const ageBandFor = (place: number): StudentProfile["ageBand"] => (place < 2 ? "12-13" : "14-16");

export async function makeChild(adult: Adult, input: NewChild, now = new Date()): Promise<NewChildResult> {
  const name = tidy(input.name);
  const username = normaliseUsername(input.username);
  const classes = classChoices(adult.country);
  const place = classes.findIndex((c) => c.id === input.classId);
  const subjectIds = classes[place]?.subjects.map((s) => s.id).filter((id) => input.subjectIds.includes(id)) ?? [];

  const errors: NewChildErrors = {};
  const nameProblem = textProblem(name, "The name", LIMITS.studentName);
  if (nameProblem) errors.name = nameProblem;
  if (place < 0) errors.classId = "Choose the class.";
  else if (subjectIds.length === 0) errors.subjects = "Choose at least one subject.";
  const usernameProblem = input.username.trim() ? usernameError(username) : "Choose a username. Your child logs in with it.";
  if (usernameProblem) errors.username = usernameProblem;
  const passwordProblem = input.way === "together" ? passwordError(input.password, username) : undefined;
  if (passwordProblem) errors.password = passwordProblem;
  if (!input.agree) errors.agree = "Read the privacy notice and tick the box to continue.";
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  if (!(await allowSignInAttempt(signInAttemptKey("make-child", adult.id)))) return { ok: false, errors: { form: "That's a lot of tries. Wait a minute, then try again." } };
  if ((await childrenOf(adult.id)).length >= MAX_CHILDREN) return { ok: false, errors: { form: `You can have up to ${MAX_CHILDREN} children linked.` } };
  const taken: NewChildResult = { ok: false, errors: { username: "That username is taken. Try adding a number or initials." } };
  if (await isTaken("username", username)) return taken;

  const childId = crypto.randomUUID();
  const oneTime = input.way === "one-time" ? oneTimePassword() : null;
  const gone = new Error("taken");
  try {
    await inTransaction(async () => {
      // No consent of the child's own is written: they read the notice themselves at the first log-in.
      await writeProfileById(childId, { ...DEFAULT_STUDENT_PROFILE, preferredName: name, classLevel: input.classId, ageBand: ageBandFor(place), examTargets: ["none"], selectedSubjectIds: subjectIds, onboarded: true });
      const made = await createAccountFor({ kind: "username", identifier: username, name, password: oneTime ?? input.password, profileId: childId, role: "student", temporary: oneTime !== null });
      if (!made.ok) throw gone;
      await linkGuardian({ adultId: adult.id, childId, via: "made", shares: null, consent: { at: now.toISOString(), noticeVersion: getPrivacyNotice().version } });
      await record({ action: "guardian-linked", said: `${adult.name} made this account for you, and is linked to you as a parent or guardian.`, actor: adult, aboutId: childId });
    });
  } catch (error) {
    if (error === gone) return taken;
    throw error;
  }
  return { ok: true, childId, name: firstNameOf(name), username, oneTime };
}
