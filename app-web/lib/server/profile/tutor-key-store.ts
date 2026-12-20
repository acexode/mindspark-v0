import "server-only";
import { cookies } from "next/headers";
import { byMode } from "@/lib/server/db/by-mode";
import { getDb } from "@/lib/server/db/client";
import { fileDataDir } from "@/lib/server/db/config";
import { createDbTutorKeyRepo, createFileTutorKeyRepo } from "./tutor-key-repo";

/**
 * A student's own online-tutor API key. Kept apart from the profile: the profile is sent to the browser and
 * returned by the profile API, a key must not be.
 *
 * Stored as plain text, keyed by the same session cookie as the profile: in `.dev-data/tutor-keys.json`
 * (gitignored) by default, or in the `tutor_keys` table with `MINDSPARK_STORE=db`. Anyone who can read the
 * storage can read it, so it suits a personal laptop; encrypt it before hosting (docs/database-design.md).
 */
const SESSION_COOKIE = "mindspark-session";

const repo = byMode({
  file: () => createFileTutorKeyRepo(fileDataDir),
  db: () => createDbTutorKeyRepo(getDb),
});

async function sessionId(): Promise<string | null> {
  return (await cookies()).get(SESSION_COOKIE)?.value ?? null;
}

export async function getTutorKey(): Promise<string | null> {
  const id = await sessionId();
  return id ? repo().get(id) : null;
}

/** Only for the signed-in student's own session; returns false when there is no session yet. */
export async function setTutorKey(key: string): Promise<boolean> {
  const id = await sessionId();
  if (!id) return false;
  await repo().set(id, key);
  return true;
}

export function clearTutorKeyFor(id: string): Promise<void> {
  return repo().remove(id);
}

export async function clearTutorKey(): Promise<void> {
  const id = await sessionId();
  if (id) await clearTutorKeyFor(id);
}
