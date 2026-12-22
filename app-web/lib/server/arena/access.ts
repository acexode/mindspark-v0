import "server-only";
import type { StudentProfile } from "@/lib/domain/student/types";
import { currentSessionId, readProfile } from "@/lib/server/profile/store";

/**
 * Who may play: any student with a profile, guests included (the Arena keeps nothing that needs an account, and a
 * guest's progress moves with them when they sign up). Checked in every Arena page and action.
 */
export async function arenaPlayer(): Promise<{ profileId: string; profile: StudentProfile } | null> {
  const profileId = await currentSessionId();
  const profile = profileId ? await readProfile() : null;
  return profileId && profile?.onboarded ? { profileId, profile } : null;
}
