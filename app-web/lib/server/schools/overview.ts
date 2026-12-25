import "server-only";
import { getCountry } from "@/lib/content/countries";
import { attention, type Attention } from "@/lib/domain/schools/attention";
import { todayIn } from "@/lib/domain/schools/calendar";
import type { LogEntry, SchoolStudent, Staff, Teaching } from "@/lib/domain/schools/types";
import type { FreeWork } from "@/lib/domain/schools/work";
import { resultsAttention } from "@/lib/server/school-results/view";
import type { SchoolPass } from "./access";
import { namedClasses, subjectNamesOf, type NamedClass } from "./view";

/** What the school's own pages are drawn from. Lists and numbers only: nothing any student has done. */
export interface ClassLine extends NamedClass {
  classTeacher: string | null;
  students: number;
  /** Subjects it takes, and how many of them someone teaches. */
  subjects: number;
  covered: number;
}

export async function classLines({ school, repo }: SchoolPass): Promise<ClassLine[]> {
  const [classes, staff, teaching, students] = await Promise.all([namedClasses(school, repo), repo.staff(), repo.teaching(), repo.students()]);
  return linesFrom(classes, staff, teaching, students);
}

function linesFrom(classes: NamedClass[], staff: Staff[], teaching: Teaching[], students: SchoolStudent[]): ClassLine[] {
  return classes.map((c) => {
    const rows = teaching.filter((t) => t.classId === c.id);
    return {
      ...c,
      classTeacher: staff.find((s) => s.id === c.classTeacherId)?.name ?? null,
      students: students.filter((s) => s.classId === c.id).length,
      subjects: rows.length,
      covered: rows.filter((t) => t.staffId).length,
    };
  });
}

export interface SchoolHome {
  counts: { classes: number; staff: number; students: number };
  attention: Attention[];
  recent: LogEntry[];
}

export async function schoolHome(pass: SchoolPass, now = Date.now()): Promise<SchoolHome> {
  const { school, repo } = pass;
  const country = getCountry(school.country);
  const [classes, staff, teaching, students, invites, recent, results] = await Promise.all([namedClasses(school, repo), repo.staff(), repo.teaching(), repo.students(), repo.openInvites(), repo.log(8), resultsAttention(pass, now)]);
  return {
    counts: { classes: classes.length, staff: staff.length, students: students.length },
    attention: [...attention({
      waiting: school.status === "waiting",
      classes,
      teaching,
      subjects: subjectNamesOf(school),
      withoutLogIn: students.filter((s) => !s.profileId).length,
      invites,
      calendar: school.calendar,
      termName: school.calendar ? (country.terms[school.calendar.term] ?? "The term") : "",
      today: todayIn(country.timeZone, now),
      now,
    }), ...results],
    recent,
  };
}

/** Everything nobody teaches yet. */
export async function freeWork({ school, repo }: SchoolPass): Promise<FreeWork[]> {
  const [classes, teaching] = await Promise.all([namedClasses(school, repo), repo.teaching()]);
  return classes.flatMap((c) => school.subjects.filter((s) => teaching.some((t) => t.classId === c.id && !t.staffId && t.subjectKey === s.key)).map((s) => ({ classId: c.id, className: c.name, subjectKey: s.key, subject: s.name })));
}
