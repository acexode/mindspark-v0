import { DEFAULT_STUDENT_PROFILE, type StudentProfile } from "@/lib/domain/student/types";
import { currentProfileId, ensureProfileId, signOut } from "@/lib/server/auth";
import { byMode } from "@/lib/server/db/by-mode";
import { getDb } from "@/lib/server/db/client";
import { fileDataDir } from "@/lib/server/db/config";
import { clearEvidenceFor } from "@/lib/server/evidence/store";
import { clearMaterialsFor } from "@/lib/server/materials/store";
import { clearSsceMocksFor } from "@/lib/server/ssce/mock-store";
import { clearAttemptsFor } from "@/lib/server/teach-back/attempts";
import { clearMocksFor } from "@/lib/server/utme/mock-store";
import { createDbProfileRepo, createFileProfileRepo } from "./profile-repo";
import { clearTutorKeyFor } from "./tutor-key-store";

/**
 * The student profile. Which profile a request works on is decided by lib/server/auth (the signed-in account's
 * profile, or a guest's); this module never reads a cookie itself. Storage is chosen by `MINDSPARK_STORE` (see
 * lib/server/db/config.ts): JSON in `.dev-data/profiles.json` by default, or a database. Pages and features
 * only see the functions below, so switching storage or sign-in never touches them.
 */

const repo = byMode({
  file: () => createFileProfileRepo(fileDataDir),
  db: () => createDbProfileRepo(getDb),
});

const getSessionId = currentProfileId;

/** Fills fields added after a profile was first saved, so older profiles read like new ones. */
function withDefaults(profile: StudentProfile): StudentProfile {
  return {
    ...DEFAULT_STUDENT_PROFILE,
    ...profile,
    topicPracticeBest: profile.topicPracticeBest ?? {},
    answeredQuestionIds: profile.answeredQuestionIds ?? {},
    visitedSubtopicIds: profile.visitedSubtopicIds ?? {},
    studyMinutes: profile.studyMinutes ?? {},
    lastStudiedAt: profile.lastStudiedAt ?? {},
    activity: profile.activity ?? {},
  };
}

/** Server Components cannot set cookies, so reads never create a session. */
export async function readProfile(): Promise<StudentProfile | null> {
  const sessionId = await getSessionId();
  if (!sessionId) return null;
  const profile = await repo().get(sessionId);
  return profile ? withDefaults(profile) : null;
}

export async function readProfileOrDefault(): Promise<StudentProfile> {
  return (await readProfile()) ?? { ...DEFAULT_STUDENT_PROFILE };
}

const ensureSessionId = ensureProfileId;

/**
 * Writes a whole profile, replacing whatever is stored. Not for app code: a profile read earlier and written back here
 * loses any change made in between (a guard test enforces this). Change a profile with `updateProfile`. Kept for tests
 * and tools. Only callable from Server Actions and Route Handlers, which may set cookies.
 */
export async function writeProfile(profile: StudentProfile): Promise<StudentProfile> {
  const sessionId = await ensureSessionId();
  await repo().put(sessionId, profile);
  return profile;
}

/**
 * Read-change-write as one unit, so two requests from the same student cannot overwrite each other's change: a row lock
 * in the database; in file mode the read and write run with no `await` between them, so one process serialises them.
 * Keep `updater` synchronous and quick (no model calls, no evidence appends): do those before or after.
 */
export async function updateProfile(
  updater: (current: StudentProfile) => StudentProfile,
): Promise<StudentProfile> {
  const sessionId = await ensureSessionId();
  return repo().update(sessionId, (current) => updater(current ? withDefaults(current) : { ...DEFAULT_STUDENT_PROFILE }));
}

/** The profile id the request belongs to, if any (the name predates accounts: it is the profile id). */
export async function currentSessionId(): Promise<string | null> {
  return getSessionId();
}

/** Reads a profile by id, for the moment before the cookie points at it. */
export async function readProfileById(sessionId: string): Promise<StudentProfile | null> {
  const profile = await repo().get(sessionId);
  return profile ? { ...DEFAULT_STUDENT_PROFILE, ...profile } : null;
}

/** Writes a profile under an explicit id (sign-up creates it before the cookie exists). */
export async function writeProfileById(sessionId: string, profile: StudentProfile): Promise<void> {
  await repo().put(sessionId, profile);
}

export async function resetProfile(): Promise<void> {
  const sessionId = await getSessionId();
  if (!sessionId) return;
  await repo().remove(sessionId);
  await clearTutorKeyFor(sessionId); // a reset student must not leave their key behind
  await clearMaterialsFor(sessionId); // ...or their documents
  await clearMocksFor(sessionId); // ...or their mock exams
  await clearSsceMocksFor(sessionId);
  await clearAttemptsFor(sessionId); // ...or what they wrote in Teach Me Back
  await clearEvidenceFor(sessionId); // ...or their learning history
  await signOut(); // the browser starts again from nothing, as before
}
