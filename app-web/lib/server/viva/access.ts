import "server-only";
import type { StudentProfile } from "@/lib/domain/student/types";
import { currentSessionId, readProfile } from "@/lib/server/profile/store";

export type VivaAccess = { ok: true; profileId: string; profile: StudentProfile } | { ok: false; status: 401; message: string };

/**
 * Viva and interview practice is for every student with a profile; which kinds of session they see follows their
 * level. Every page, route and action asks here first.
 */
export async function vivaAccess(): Promise<VivaAccess> {
  const profileId = await currentSessionId();
  const profile = profileId ? await readProfile() : null;
  if (!profileId || !profile) return { ok: false, status: 401, message: "Set up your profile first." };
  return { ok: true, profileId, profile };
}
