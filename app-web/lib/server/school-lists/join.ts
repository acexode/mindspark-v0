import "server-only";
import { getCountry } from "@/lib/content/countries";
import { loginState } from "@/lib/domain/school-lists/status";
import { nameProblem, tidyName } from "@/lib/domain/school-lists/names";
import type { School, SchoolStudent } from "@/lib/domain/schools/types";
import type { StudentProfile } from "@/lib/domain/student/types";
import { guardiansOf, linkGuardian, setGuardianConsent } from "@/lib/server/adults/guardians";
import { inTransaction } from "@/lib/server/db/client";
import { deleteEverything } from "@/lib/server/erasure";
import { updateProfileById } from "@/lib/server/profile/store";
import { keepSchoolCards } from "@/lib/server/school-cards/keep";
import { schoolsAvailable } from "@/lib/server/schools/available";
import { lookAtInvite, spendInvite } from "@/lib/server/schools/invites";
import { record } from "@/lib/server/schools/log";
import { detachElsewhere, forSchool, placesOf, type SchoolRepo } from "@/lib/server/schools/repo";
import { syncClass } from "@/lib/server/schools/rooms";
import { nameOfClass, no, type Outcome } from "./access";
import { loginFacts } from "./facts";

/** A student and their place on a school's list. The profile id always comes from lib/server/auth, never from the browser. */
export interface Place {
  school: string;
  className: string;
  /** Their name on the school's list. */
  listedAs: string;
  /** Another school they are in now, which joining this one ends. */
  leaving: string | null;
}

interface Found {
  repo: SchoolRepo;
  school: School;
  student: SchoolStudent;
  code: string;
  /** An account the school made for this name that nobody has used, to be cleared away. */
  unused: string | null;
}

const GONE = "That code doesn't work any more. Ask your school for a new one.";

async function placeFor(profileId: string, profile: StudentProfile, raw: string): Promise<Outcome<Found>> {
  if (!schoolsAvailable()) return no(GONE);
  if (profile.educationLevel === "undergraduate") return no("Your account is set up for university, and this code is for a secondary school. Ask the school whose name is on it.");
  const look = await lookAtInvite("student", raw, profileId);
  if (!look.ok) return look;
  const { grant, schoolId } = look.invite;
  if (grant.kind !== "student" || !schoolId) return no(GONE);
  const repo = forSchool(schoolId);
  const [school, student] = await Promise.all([repo.school(), repo.studentById(grant.studentId)]);
  if (!school || school.status !== "approved" || !student || student.leftAt || !student.classId) return no(GONE);
  if (student.profileId === profileId) return no("You're already on this school's list with this account. There is nothing more to do.");
  const here = (await placesOf(profileId)).find((p) => p.school.id === schoolId);
  if (here) return no(`You're already at ${school.name}, listed as ${here.student.name}. If that isn't you, tell your class teacher.`);
  if (!student.profileId) return { ok: true, repo, school, student, code: look.code, unused: null };
  const state = loginState(student, (await loginFacts([student.profileId])).get(student.profileId));
  if (state !== "none" && state !== "waiting") return no("Another account is already using this place on the list. If it isn't yours, tell your class teacher.");
  return { ok: true, repo, school, student, code: look.code, unused: student.profileId };
}

export async function lookAtPlace(profileId: string, profile: StudentProfile, raw: string): Promise<Outcome<{ place: Place; code: string }>> {
  const found = await placeFor(profileId, profile, raw);
  if (!found.ok) return found;
  const klass = await found.repo.classById(found.student.classId!);
  const [elsewhere] = await placesOf(profileId);
  return { ok: true, code: found.code, place: { school: found.school.name, className: klass ? nameOfClass(getCountry(found.school.country), klass) : "", listedAs: found.student.name, leaving: elsewhere?.school.name ?? null } };
}

/**
 * The student says yes: their own account takes the place on the list, with everything they have done in it. An unused
 * account the school had made for them goes, and a parent already linked to that one is linked to theirs instead.
 */
export async function joinSchool(profileId: string, profile: StudentProfile, raw: string): Promise<Outcome<{ school: string }>> {
  const found = await placeFor(profileId, profile, raw);
  if (!found.ok) return found;
  const { repo, school, student, unused } = found;
  const now = new Date().toISOString();
  const done = await inTransaction(async () => {
    if (!(await spendInvite("student", found.code))) return false;
    const fresh = await repo.studentById(student.id);
    if (!fresh || fresh.leftAt || fresh.profileId !== unused) return false;
    // Before any school lets go of the account: the results it published stay with the student.
    await keepSchoolCards(profileId, now);
    // A place they had at this school before, and left, lets go of their account.
    for (const old of (await repo.students({ left: true })).filter((s) => s.profileId === profileId)) await repo.changeStudent(old.id, { profileId: null, madeBySchool: false, agreedAt: null });
    await repo.changeStudent(student.id, { profileId, madeBySchool: false, agreedAt: now });
    if (unused) {
      await repo.repointParentCodes(unused, profileId);
      for (const g of await guardiansOf(unused)) {
        await linkGuardian({ adultId: g.adultId, childId: profileId, via: g.via, shares: g.shares, consent: null });
        if (g.consent) await setGuardianConsent(g.adultId, profileId, g.consent);
      }
    }
    const self = { id: profileId, name: student.name };
    for (const old of await detachElsewhere(profileId, school.id)) {
      if (!old.wasThere) continue;
      if (old.classId) await syncClass(forSchool(old.schoolId), old.classId);
      await record({ action: "student-left", said: `${old.name} has joined another school, and their account went with them.`, actor: self, schoolId: old.schoolId });
    }
    await syncClass(repo, student.classId!);
    await record({ action: "student-linked", said: `${student.name} joined with their own account and agreed to what staff can see.`, actor: self, aboutId: profileId, schoolId: school.id });
    return true;
  });
  if (!done) return no(GONE);
  // After the change, not inside it: every store is cleared at once, and a half-done clear-up only leaves an account nobody has a password for.
  if (unused) await deleteEverything(unused);
  return { ok: true, school: school.name };
}

/* ------------------------------------------------ agreeing */

/** Places that wait for this student to say yes. */
export async function toAgree(profileId: string): Promise<Array<{ schoolId: string; school: string; className: string; listedAs: string }>> {
  if (!schoolsAvailable()) return [];
  const waiting = (await placesOf(profileId)).filter((p) => !p.student.agreedAt && p.school.status === "approved");
  return Promise.all(
    waiting.map(async ({ school, student }) => {
      const klass = student.classId ? await forSchool(school.id).classById(student.classId) : null;
      return { schoolId: school.id, school: school.name, className: klass ? nameOfClass(getCountry(school.country), klass) : "", listedAs: student.name };
    }),
  );
}

async function setAgreed(profileId: string, schoolId: string, agreed: boolean, said: (name: string) => string): Promise<Outcome> {
  const place = (await placesOf(profileId)).find((p) => p.school.id === schoolId);
  if (!place) return no("You're no longer on this school's list.");
  if ((place.student.agreedAt !== null) === agreed) return { ok: true };
  const repo = forSchool(schoolId);
  await inTransaction(async () => {
    await repo.changeStudent(place.student.id, { agreedAt: agreed ? new Date().toISOString() : null });
    if (place.student.classId) await syncClass(repo, place.student.classId);
    await record({ action: "student-linked", said: said(place.student.name), actor: { id: profileId, name: place.student.name }, aboutId: profileId, schoolId });
  });
  return { ok: true };
}

/** `calledName`: what they want Mindspark to call them. The school's list keeps the name it has. */
export async function agreeToSchool(profileId: string, schoolId: string, calledName: string): Promise<Outcome> {
  const name = tidyName(calledName);
  if (!name) return no("Say what Mindspark should call you.");
  const problem = nameProblem(name);
  if (problem) return no(problem);
  const done = await setAgreed(profileId, schoolId, true, (listed) => `${listed} agreed to what staff can see.`);
  if (done.ok) await updateProfileById(profileId, (p) => ({ ...p, preferredName: name }));
  return done;
}

/** Staff go back to seeing only the name on the list, at once. */
export const takeBackAgreement = (profileId: string, schoolId: string): Promise<Outcome> => setAgreed(profileId, schoolId, false, (listed) => `${listed} stopped sharing their learning with staff.`);
