import "server-only";
import type { StudentProfile } from "@/lib/domain/student/types";
import { accountForProfile } from "@/lib/server/accounts/store";
import { currentSessionId, readProfile } from "@/lib/server/profile/store";

export type UtmeAccess =
  | { ok: true; profileId: string; profile: StudentProfile }
  | { ok: false; status: 401 | 403; reason: "no-profile" | "no-account" | "not-eligible"; message: string };

const UTME_CLASSES = new Set(["SS2", "SS3"]);

/** Pure eligibility, shared by the nav and the access check. */
export function utmeEligible(profile: Pick<StudentProfile, "educationLevel" | "classLevel">): boolean {
  return profile.educationLevel === "secondary" && UTME_CLASSES.has(profile.classLevel);
}

/**
 * UTME prep is for SS2 and SS3 students with an account: progress and the 210+ promise must belong to a
 * person who can log back in, not to a guest browser. Every page, route and action asks here first.
 */
export async function utmeAccess(): Promise<UtmeAccess> {
  const profileId = await currentSessionId();
  const profile = profileId ? await readProfile() : null;
  if (!profileId || !profile) return { ok: false, status: 401, reason: "no-profile", message: "Set up your profile first." };
  if (!utmeEligible(profile)) return { ok: false, status: 403, reason: "not-eligible", message: "UTME prep is for SS2 and SS3 students." };
  if (!accountForProfile(profileId)) return { ok: false, status: 401, reason: "no-account", message: "Create an account to start UTME prep." };
  return { ok: true, profileId, profile };
}
