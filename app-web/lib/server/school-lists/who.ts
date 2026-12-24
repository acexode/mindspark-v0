import "server-only";
import { getCountry } from "@/lib/content/countries";
import type { StaffJob } from "@/lib/domain/school-lists/sees";
import { momentIn } from "@/lib/domain/school-lists/when";
import type { LogEntry } from "@/lib/domain/schools/types";
import { guardiansOf } from "@/lib/server/adults/guardians";
import { faceOf } from "@/lib/server/classes/membership";
import { classRepo } from "@/lib/server/classes/store";
import { schoolsAvailable } from "@/lib/server/schools/available";
import { allAbout, unseenAbout } from "@/lib/server/schools/log";
import { forSchool, placesOf } from "@/lib/server/schools/repo";
import { nameOfClass } from "./access";

/** Everyone who can see something of a student's, for that student only. */
export interface StaffPerson {
  name: string;
  jobs: StaffJob[];
  /** What they teach this student. */
  subjects: string[];
}
export interface SchoolSeeing {
  id: string;
  name: string;
  className: string;
  /** Before this they see the name on the list and nothing else. */
  agreedOn: string | null;
  /** The school made the account, so it can give a new password. */
  madeBySchool: boolean;
  staff: StaffPerson[];
}
export interface Happened {
  id: string;
  /** What happened, said to the student. */
  said: string;
  by: string;
  when: string;
  isNew: boolean;
}
export interface WhoCanSee {
  schools: SchoolSeeing[];
  parents: string[];
  /** Classes joined with a teacher's own code, outside any school: test results only. */
  teachers: Array<{ id: string; teacher: string; className: string }>;
  happened: Happened[];
}

async function schoolSeeing({ school, student }: Awaited<ReturnType<typeof placesOf>>[number]): Promise<SchoolSeeing> {
  const repo = forSchool(school.id);
  const [staff, classes, teaching] = await Promise.all([repo.staff(), repo.classes(), student.classId ? repo.teaching({ classId: student.classId }) : []]);
  const klass = classes.find((c) => c.id === student.classId);
  const people = staff.flatMap((s): StaffPerson[] => {
    const subjects = teaching.filter((t) => t.staffId === s.id).flatMap((t) => school.subjects.find((x) => x.key === t.subjectKey)?.name ?? []);
    const jobs: StaffJob[] = [...(subjects.length > 0 ? (["teacher"] as const) : []), ...(klass?.classTeacherId === s.id ? (["class-teacher"] as const) : []), ...(s.admin ? (["admin"] as const) : [])];
    return jobs.length > 0 ? [{ name: s.name, jobs, subjects }] : [];
  });
  const country = getCountry(school.country);
  return { id: school.id, name: school.name, className: klass ? nameOfClass(country, klass) : "", agreedOn: student.agreedAt ? momentIn(student.agreedAt, country.timeZone) : null, madeBySchool: student.madeBySchool, staff: people };
}

/** The record is written for the school to read; the student is spoken to. */
function saidToStudent(entry: LogEntry, own: boolean): string {
  if (own && entry.action === "student-linked") {
    if (entry.said.includes("stopped sharing")) return "You stopped sharing your learning with staff.";
    return entry.said.includes("own account") ? "You joined your school with this account, and agreed to what staff can see." : "You agreed to what staff can see.";
  }
  switch (entry.action) {
    case "password-reset":
      return "You were given a new one-time password, and signed out everywhere.";
    case "student-left":
      return "You were marked as having left the school. Staff there can no longer see your learning.";
    case "student-moved":
      return entry.said.replace(/^Moved .+? (?=(from|up) )/, "You were moved ").replace(/^Put .+? back on the list/, "You were put back on the school's list");
    default:
      return entry.said;
  }
}

/** A student's country is their school's. With no school it is the first country, as for everyone before there was a choice. */
export const countryOf = async (profileId: string) => getCountry(schoolsAvailable() ? (await placesOf(profileId))[0]?.school.country : undefined);

const toHappened = (entries: readonly LogEntry[], profileId: string, timeZone: string): Happened[] =>
  entries.map((e) => ({ id: e.id, said: saidToStudent(e, e.actorId === profileId), by: e.actorId === profileId ? "You" : e.actorName, when: momentIn(e.at, timeZone), isNew: e.seenAt === null && e.actorId !== profileId }));

export async function whoCanSee(profileId: string): Promise<WhoCanSee> {
  const memberships = await classRepo().membershipsOf(profileId);
  const rooms = (await Promise.all(memberships.map((m) => classRepo().getClass(m.classId)))).flatMap((r) => (r && !r.schoolId ? [r] : []));
  const teachers = (await Promise.all(rooms.map(faceOf))).map((f) => ({ id: f.id, teacher: f.teacher, className: f.name }));
  if (!schoolsAvailable()) return { schools: [], parents: [], teachers, happened: [] };
  const [places, links, entries, country] = await Promise.all([placesOf(profileId), guardiansOf(profileId), allAbout(profileId), countryOf(profileId)]);
  const parents = await Promise.all(links.map(async (g) => (await classRepo().getTeacher(g.adultId))?.name ?? "A parent or guardian"));
  return { schools: await Promise.all(places.map(schoolSeeing)), parents, teachers, happened: toHappened(entries, profileId, country.timeZone) };
}

/** For Home: what other people did to this account that the student hasn't been shown. */
export async function newsFor(profileId: string): Promise<Happened[]> {
  if (!schoolsAvailable()) return [];
  const entries = (await unseenAbout(profileId)).filter((e) => e.actorId !== profileId);
  return entries.length === 0 ? [] : toHappened(entries, profileId, (await countryOf(profileId)).timeZone);
}
