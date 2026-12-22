import "server-only";
import type { StudentProfile } from "@/lib/domain/student/types";
import { currentSessionId, readProfile } from "@/lib/server/profile/store";

export type BoardAccess = { ok: true; profileId: string; profile: StudentProfile } | { ok: false; status: 401; message: string };

/** The board is for every student with a profile, guests too. Every page, route and action asks here first. */
export async function boardAccess(): Promise<BoardAccess> {
  const profileId = await currentSessionId();
  const profile = profileId ? await readProfile() : null;
  if (!profileId || !profile) return { ok: false, status: 401, message: "Set up your profile first." };
  return { ok: true, profileId, profile };
}
