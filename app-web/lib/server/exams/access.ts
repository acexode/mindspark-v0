import "server-only";
import { IGCSE } from "@/lib/content/class-visibility";
import type { StudentProfile } from "@/lib/domain/student/types";
import { currentAccount } from "@/lib/server/auth";
import { currentSessionId, readProfile } from "@/lib/server/profile/store";

export type ExamAccess =
  | { ok: true; profileId: string; profile: StudentProfile }
  | { ok: false; status: 401 | 403; reason: "no-profile" | "no-account" | "not-eligible"; message: string };

const EXAM_CLASSES = new Set(["SS2", "SS3"]);

/** Pure eligibility for exam prep (UTME and SSCE), shared by the nav and the access checks. */
export function examPrepEligible(profile: Pick<StudentProfile, "educationLevel" | "classLevel">): boolean {
  return profile.educationLevel === "secondary" && EXAM_CLASSES.has(profile.classLevel);
}

/** Both years of an IGCSE course, for its own papers (/igcse). These students are never offered UTME or WAEC/NECO. */
export function igcseEligible(profile: Pick<StudentProfile, "educationLevel" | "classLevel">): boolean {
  return profile.educationLevel === "secondary" && (IGCSE as readonly string[]).includes(profile.classLevel);
}

/**
 * Exam prep is for the students of its own classes, with an account: progress must belong to a person who can log
 * back in, not to a guest browser. Each section words its own refusals.
 */
export async function examAccess(messages: { notEligible: string; noAccount: string }, eligible: (profile: StudentProfile) => boolean = examPrepEligible): Promise<ExamAccess> {
  const profileId = await currentSessionId();
  const profile = profileId ? await readProfile() : null;
  if (!profileId || !profile) return { ok: false, status: 401, reason: "no-profile", message: "Set up your profile first." };
  if (!eligible(profile)) return { ok: false, status: 403, reason: "not-eligible", message: messages.notEligible };
  if ((await currentAccount())?.profileId !== profileId) return { ok: false, status: 401, reason: "no-account", message: messages.noAccount };
  return { ok: true, profileId, profile };
}
