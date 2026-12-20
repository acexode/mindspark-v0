import { cookies } from "next/headers";
import { DEFAULT_STUDENT_PROFILE, type StudentProfile } from "@/lib/domain/student/types";
import { byMode } from "@/lib/server/db/by-mode";
import { getDb } from "@/lib/server/db/client";
import { fileDataDir } from "@/lib/server/db/config";
import { clearEvidenceFor } from "@/lib/server/evidence/store";
import { clearMaterialsFor } from "@/lib/server/materials/store";
import { clearSsceMocksFor } from "@/lib/server/ssce/mock-store";
import { clearMocksFor } from "@/lib/server/utme/mock-store";
import { createDbProfileRepo, createFileProfileRepo } from "./profile-repo";
import { clearTutorKeyFor } from "./tutor-key-store";

/**
 * The student profile, keyed by a session cookie. Storage is chosen by `MINDSPARK_STORE` (see
 * lib/server/db/config.ts): JSON in `.dev-data/profiles.json` by default, or a database. Pages and features
 * only see the functions below, so switching storage never touches them.
 */
const SESSION_COOKIE = "mindspark-session";

const repo = byMode({
  file: () => createFileProfileRepo(fileDataDir),
  db: () => createDbProfileRepo(getDb),
});

const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 60 * 24 * 365,
};

async function getSessionId(): Promise<string | null> {
  const jar = await cookies();
  return jar.get(SESSION_COOKIE)?.value ?? null;
}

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

async function ensureSessionId(): Promise<string> {
  const jar = await cookies();
  let sessionId = jar.get(SESSION_COOKIE)?.value;
  if (!sessionId) {
    sessionId = crypto.randomUUID();
    jar.set(SESSION_COOKIE, sessionId, SESSION_COOKIE_OPTIONS);
  }
  return sessionId;
}

/** Only callable from Server Actions and Route Handlers, which may set cookies. */
export async function writeProfile(profile: StudentProfile): Promise<StudentProfile> {
  const sessionId = await ensureSessionId();
  await repo().put(sessionId, profile);
  return profile;
}

/** Read-change-write as one unit, so two requests from the same student cannot overwrite each other's change. */
export async function updateProfile(
  updater: (current: StudentProfile) => StudentProfile,
): Promise<StudentProfile> {
  const sessionId = await ensureSessionId();
  return repo().update(sessionId, (current) => updater(current ? withDefaults(current) : { ...DEFAULT_STUDENT_PROFILE }));
}

/** The profile session the request belongs to, if any. Accounts point at one of these. */
export async function currentSessionId(): Promise<string | null> {
  return getSessionId();
}

/** Makes this browser the owner of a profile (logging in, or signing up). Server Actions and Route Handlers only. */
export async function startSession(sessionId: string): Promise<void> {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, sessionId, SESSION_COOKIE_OPTIONS);
}

/** Logs out: the browser forgets the profile, but the profile itself stays for the next log-in. */
export async function endSession(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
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
  const jar = await cookies();
  const sessionId = jar.get(SESSION_COOKIE)?.value;
  if (!sessionId) return;
  await repo().remove(sessionId);
  await clearTutorKeyFor(sessionId); // a reset student must not leave their key behind
  await clearMaterialsFor(sessionId); // ...or their documents
  await clearMocksFor(sessionId); // ...or their mock exams
  await clearSsceMocksFor(sessionId);
  await clearEvidenceFor(sessionId); // ...or their learning history
  jar.delete(SESSION_COOKIE);
}
