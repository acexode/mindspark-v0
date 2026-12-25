import "server-only";
import { keepCopies } from "@/lib/domain/school-cards/kept";
import type { StudentProfile } from "@/lib/domain/student/types";
import { updateProfileById } from "@/lib/server/profile/store";
import { schoolsAvailable } from "@/lib/server/schools/available";
import { publishedCardsOf } from "@/lib/server/schools/repo-records";

/** Cards published about this student by any school still holding their account. None without the database. */
export const publishedFor = async (profileId: string) => (schoolsAvailable() ? publishedCardsOf(profileId) : []);

const adding = (profile: StudentProfile, live: Awaited<ReturnType<typeof publishedFor>>, now: string): StudentProfile => {
  if (live.length === 0) return profile;
  const before = profile.termResults ?? { terms: [], updatedAt: now };
  return { ...profile, termResults: { ...before, fromSchool: keepCopies(before.fromSchool ?? [], live, now) } };
};

/** The profile with a copy of every published card in it: for the file a student or parent downloads. Nothing is saved. */
export async function withCopies(profileId: string, profile: StudentProfile, now = new Date().toISOString()): Promise<StudentProfile> {
  return adding(profile, await publishedFor(profileId), now);
}

/**
 * Copies every published card into the student's own profile. Called before a school lets go of their account (they join
 * another school, or take a new place at the same one), in the same transaction: afterwards the school's card points at
 * nobody, and the student could not read it again.
 */
export async function keepSchoolCards(profileId: string, now = new Date().toISOString()): Promise<void> {
  const live = await publishedFor(profileId);
  if (live.length > 0) await updateProfileById(profileId, (profile) => adding(profile, live, now));
}
