import "server-only";
import { currentProfileId } from "@/lib/server/auth";
import { byMode } from "@/lib/server/db/by-mode";
import { getDb } from "@/lib/server/db/client";
import { fileDataDir } from "@/lib/server/db/config";
import { derivedKey } from "@/lib/server/secrets/secret-key";
import { createDbTutorKeyRepo, createFileTutorKeyRepo, createSealedTutorKeyRepo } from "./tutor-key-repo";
import type { ProfileEraser } from "@/lib/server/erasure/types";

/**
 * A student's own online-tutor API key. Kept apart from the profile: the profile is sent to the browser and
 * returned by the profile API, a key must not be.
 *
 * Encrypted at rest with AES-256-GCM (key from MINDSPARK_SECRET_KEY, or a generated `.dev-data/secret-key` locally;
 * lib/server/secrets), keyed by the same profile id as the profile: in `.dev-data/tutor-keys.json` (gitignored) by
 * default, or in the `tutor_keys` table with `MINDSPARK_STORE=db`. Keys saved in plain text before are sealed when
 * next read.
 */
const tutorKeySecret = () => derivedKey("tutor-keys/v1");

const repo = byMode({
  file: () => createSealedTutorKeyRepo(createFileTutorKeyRepo(fileDataDir), tutorKeySecret),
  db: () => createSealedTutorKeyRepo(createDbTutorKeyRepo(getDb), tutorKeySecret),
});

const sessionId = currentProfileId;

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

/** The tutor key's part in deleting a student (lib/server/erasure). */
export const tutorKeyEraser: ProfileEraser = {
  name: "tutor-key",
  holdsWhat: "the student's own online-tutor API key (encrypted)",
  tables: ["tutor_keys"],
  erase: clearTutorKeyFor,
  holds: async (id) => (await repo().get(id)) !== null,
};

export async function clearTutorKey(): Promise<void> {
  const id = await sessionId();
  if (id) await clearTutorKeyFor(id);
}
