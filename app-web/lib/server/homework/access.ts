import "server-only";
import type { LimitKind } from "@/lib/domain/ai-usage/limits";
import type { StudentProfile } from "@/lib/domain/student/types";
import { tutorProviders } from "@/lib/server/ai/providers";
import { meter } from "@/lib/server/ai/usage/meter";
import { currentSessionId, readProfile } from "@/lib/server/profile/store";
import { getTutorKey } from "@/lib/server/profile/tutor-key-store";

/** Homework help is for every student with a profile (secondary and university, guests too). Each page and action asks here. */
export type HomeworkAccess = { ok: true; profileId: string; profile: StudentProfile } | { ok: false; status: 401; message: string };

export async function homeworkAccess(): Promise<HomeworkAccess> {
  const profileId = await currentSessionId();
  const profile = profileId ? await readProfile() : null;
  if (!profileId || !profile) return { ok: false, status: 401, message: "Set up your profile first." };
  return { ok: true, profileId, profile };
}

/**
 * Whether a photo can be read right now: it needs an online model (the student's key or the operator's), and the
 * operator's only while today's allowance lasts. Cheap: no network call.
 */
export type PhotoReadiness = { ready: true } | { ready: false; reason: "offline" } | { ready: false; reason: "limited"; kind: LimitKind };

export async function photoReadiness(): Promise<PhotoReadiness> {
  const key = (await getTutorKey()) ?? undefined;
  const online = tutorProviders(process.env, key, undefined, "careful").filter((p) => p.name !== "ollama");
  if (online.length === 0) return { ready: false, reason: "offline" };
  const { providers, limited } = await meter("homework-extract", online);
  if (providers.length > 0) return { ready: true };
  return limited ? { ready: false, reason: "limited", kind: limited } : { ready: false, reason: "offline" };
}

/** True when anything but the local model could receive what the student types, for the privacy line. */
export async function homeworkMayLeaveThisLaptop(): Promise<boolean> {
  const key = (await getTutorKey()) ?? undefined;
  return tutorProviders(process.env, key).some((provider) => provider.name !== "ollama");
}
