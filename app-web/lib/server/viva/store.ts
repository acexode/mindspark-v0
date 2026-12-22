import type { VivaSession } from "@/lib/domain/viva/types";
import { byMode } from "@/lib/server/db/by-mode";
import { getDb } from "@/lib/server/db/client";
import { fileDataDir } from "@/lib/server/db/config";
import type { ProfileEraser } from "@/lib/server/erasure/types";
import { createDbVivaRepo, createFileVivaRepo } from "./viva-repo";

/**
 * A student's viva and interview sessions, per profile: `.dev-data/viva/` by default, the `viva_sessions` table with
 * `MINDSPARK_STORE=db`. Kept until the student deletes them (or their account); a student may keep up to
 * MAX_VIVA_SESSIONS at once. Nothing here touches mastery. Every function takes the profile id explicitly.
 */
export const MAX_VIVA_SESSIONS = 40;

const repo = byMode({
  file: () => createFileVivaRepo(fileDataDir),
  db: () => createDbVivaRepo(getDb),
});

/** Newest first. */
export async function listVivaSessions(profileId: string): Promise<VivaSession[]> {
  return (await repo().list(profileId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getVivaSession(profileId: string, id: string): Promise<VivaSession | null> {
  return (await repo().list(profileId)).find((s) => s.id === id) ?? null;
}

export type NewVivaSession = Omit<VivaSession, "id" | "createdAt" | "updatedAt" | "status" | "plan" | "turns" | "dropped">;

export async function createVivaSession(profileId: string, input: NewVivaSession, now = new Date()): Promise<{ ok: true; session: VivaSession } | { ok: false; reason: "full" }> {
  if ((await repo().count(profileId)) >= MAX_VIVA_SESSIONS) return { ok: false, reason: "full" };
  const at = now.toISOString();
  const session: VivaSession = { ...input, id: `v-${crypto.randomUUID().slice(0, 12)}`, createdAt: at, updatedAt: at, status: "ready", plan: [], turns: [], dropped: 0 };
  await repo().insert(profileId, session);
  return { ok: true, session };
}

/** The one way to change a session: `change` gets the stored value and returns the new one, or null to leave it. */
export function changeVivaSession(profileId: string, id: string, change: (current: VivaSession) => VivaSession | null): Promise<VivaSession | null> {
  return repo().modify(profileId, id, change);
}

export function deleteVivaSession(profileId: string, id: string): Promise<boolean> {
  return repo().remove(profileId, id);
}

/** An import from another device: ids and dates kept, ids already here skipped, the limit still holds. */
export async function restoreVivaSessions(profileId: string, sessions: readonly VivaSession[]): Promise<number> {
  const existing = new Set((await repo().list(profileId)).map((s) => s.id));
  let room = MAX_VIVA_SESSIONS - existing.size;
  let restored = 0;
  for (const session of sessions) {
    if (room <= 0) break;
    if (existing.has(session.id)) continue;
    await repo().insert(profileId, session);
    existing.add(session.id);
    room -= 1;
    restored += 1;
  }
  return restored;
}

export function clearVivaFor(profileId: string): Promise<void> {
  return repo().clear(profileId);
}

/** The viva simulator's part in deleting a student (lib/server/erasure). */
export const vivaEraser: ProfileEraser = {
  name: "viva",
  holdsWhat: "viva and interview practice: the outline of the student's uploaded document, the panel's questions, their typed answers and the feedback",
  tables: ["viva_sessions"],
  erase: clearVivaFor,
  holds: async (profileId) => (await repo().count(profileId)) > 0,
};
