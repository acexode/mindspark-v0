import "server-only";
import { resolveCloudModel } from "@/lib/server/ai/cloud-models";
import { tutorProviders, type TutorProvider } from "@/lib/server/ai/providers";
import { meter } from "@/lib/server/ai/usage/meter";
import type { AiFeature, LimitKind } from "@/lib/domain/ai-usage/limits";
import { currentSessionId, readProfile } from "@/lib/server/profile/store";
import { getTutorKey } from "@/lib/server/profile/tutor-key-store";

export type StudyLabAccess =
  | { ok: true; profileId: string }
  | { ok: false; status: 401 | 403; message: string };

/** The study lab is for undergraduates with a profile. Every route and action asks here first. */
export async function studyLabAccess(): Promise<StudyLabAccess> {
  const profileId = await currentSessionId();
  const profile = profileId ? await readProfile() : null;
  if (!profileId || !profile) return { ok: false, status: 401, message: "Set up your profile first." };
  if (profile.educationLevel !== "undergraduate") return { ok: false, status: 403, message: "The study lab is for university students." };
  return { ok: true, profileId };
}

/**
 * True when anything other than the local model could receive a student's text: their own saved key, or an online
 * provider the operator configured in the environment. It decides which privacy notice the upload form shows.
 * Cheap on purpose: it never calls the network.
 */
export async function textMayLeaveThisLaptop(): Promise<boolean> {
  const key = (await getTutorKey()) ?? undefined;
  return tutorProviders(process.env, key).some((provider) => provider.name !== "ollama");
}

/**
 * The models to try for this student, in the tutor's order, so a laptop with no internet falls back to Ollama.
 * Through the usage meter: `limited` is set when today's Study lab allowance left the operator's model out.
 */
export async function providersForStudent(feature: AiFeature = "study-lab"): Promise<{ providers: TutorProvider[]; limited: LimitKind | null }> {
  const key = (await getTutorKey()) ?? undefined;
  const model = key ? await resolveCloudModel(key) : undefined;
  return meter(feature, tutorProviders(process.env, key, model, "careful"), { level: "undergraduate" });
}

/** Topic guides are written from the model's own knowledge, so the better online model goes first and the local one is the fallback. */
export async function providersOnlineFirst(feature: AiFeature = "study-lab"): Promise<{ providers: TutorProvider[]; online: boolean; limited: LimitKind | null }> {
  const { providers, limited } = await providersForStudent(feature);
  const online = providers.filter((p) => p.name !== "ollama");
  return { providers: [...online, ...providers.filter((p) => p.name === "ollama")], online: online.length > 0, limited };
}

/** Who a topic guide is for, from the profile, e.g. "Year2, MBBS". Never taken from the browser. */
export async function studentAudience(): Promise<string | undefined> {
  const profile = await readProfile();
  if (!profile) return undefined;
  const parts = [profile.classLevel?.replace(/^Year(\d)/, "Year $1"), profile.programme].filter((p): p is string => Boolean(p));
  return parts.length > 0 ? parts.join(", ") : undefined;
}
