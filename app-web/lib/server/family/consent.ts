import "server-only";
import { getPrivacyNotice } from "@/lib/content/legal";
import { needsConsent } from "@/lib/domain/privacy/consent";
import type { StudentProfile } from "@/lib/domain/student/types";
import { guardiansOf } from "@/lib/server/adults/guardians";
import { schoolsAvailable } from "@/lib/server/schools/available";

/** Whether a linked parent has agreed to today's notice for this student, so the student needn't vouch for them. */
export async function parentHasAgreed(childId: string | undefined): Promise<boolean> {
  if (!childId || !schoolsAvailable()) return false;
  const { version } = getPrivacyNotice();
  return (await guardiansOf(childId)).some((g) => g.consent !== null && g.consent.noticeVersion >= version);
}

/** Whether an account has to be asked about the notice before it goes on. Reads the database only when it might be. */
export async function mustAgree(profileId: string, profile: Pick<StudentProfile, "consent" | "educationLevel"> | null): Promise<boolean> {
  const level = profile?.educationLevel ?? "secondary";
  const { version } = getPrivacyNotice();
  if (!needsConsent(profile?.consent, level, version)) return false;
  // Nothing a parent does stands in for the student reading the notice; it stands in only for "a parent knows".
  if (needsConsent(profile?.consent, level, version, true)) return true;
  return !(await parentHasAgreed(profileId));
}
