import "server-only";
import { isAdultRole } from "@/lib/domain/auth/validation";
import type { StudentProfile } from "@/lib/domain/student/types";
import { currentAccount, currentProfileId } from "@/lib/server/auth";
import { allowRequest } from "@/lib/server/auth/attempt-store";
import { savesForOffline } from "@/lib/server/mode";
import { readProfile } from "@/lib/server/profile/store";
import { ownerCode } from "./owner";

export type OfflineRefusal = "off" | "signed-out" | "not-a-student" | "too-many";
export type OfflineAccess = { ok: true; profileId: string; owner: string; profile: StudentProfile } | { ok: false; status: 401 | 403 | 404 | 429; reason: OfflineRefusal };

/**
 * Requests a minute, for one student. Every topic of every secondary subject is about 160, saved two at a time, so
 * a device that reaches this waits a moment and carries on; copying the whole library for every class takes hours.
 */
export const OFFLINE_LIMITS = { packs: 120, listing: 60, sync: 60 } as const;

/** Saved topics are for students, guests too, and only where this copy of Mindspark offers them (lib/server/mode.ts). */
export async function offlineAccess(kind: keyof typeof OFFLINE_LIMITS): Promise<OfflineAccess> {
  if (!savesForOffline()) return { ok: false, status: 404, reason: "off" };
  const account = await currentAccount();
  if (account && isAdultRole(account.role)) return { ok: false, status: 403, reason: "not-a-student" };
  const profileId = await currentProfileId();
  const profile = profileId ? await readProfile() : null;
  if (!profileId || !profile?.onboarded) return { ok: false, status: 401, reason: "signed-out" };
  const owner = ownerCode(profileId);
  if (!(await allowRequest(`offline-${kind}:${owner}`, OFFLINE_LIMITS[kind]))) return { ok: false, status: 429, reason: "too-many" };
  return { ok: true, profileId, owner, profile };
}

/** The refusal as a reply. The device keeps its unsent answers whatever this says. */
export function refused(access: Extract<OfflineAccess, { ok: false }>): Response {
  return Response.json({ reason: access.reason }, { status: access.status, headers: { "cache-control": "no-store", ...(access.status === 429 ? { "retry-after": "20" } : {}) } });
}
