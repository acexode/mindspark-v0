import "server-only";
import { getCountry } from "@/lib/content/countries";
import { attendanceTotals, daysOf } from "@/lib/domain/school-days/count";
import { attendanceLine, isWeekend, type AttendanceDay } from "@/lib/domain/school-days/register";
import { dateWords, todayIn } from "@/lib/domain/schools/calendar";
import type { School, SchoolStudent } from "@/lib/domain/schools/types";
import { ownClasses } from "@/lib/server/school-lists/access";
import { schoolsAvailable } from "@/lib/server/schools/available";
import { forSchool, placesOf, workplacesOf } from "@/lib/server/schools/repo";

/** One student's own days at school this term. The school's record, so it is shown whether or not they share their learning. */
export interface Attendance {
  school: string;
  term: string;
  line: string;
  /** Days they were late or absent, newest first. */
  days: Array<AttendanceDay & { dayName: string }>;
}

async function attendanceAt(school: School, student: SchoolStudent, name?: string): Promise<Attendance | null> {
  const { calendar } = school;
  if (school.status !== "approved" || !calendar) return null;
  const registers = daysOf(await forSchool(school.id).registersOf(student.id, { from: calendar.startsOn, to: calendar.endsOn }), student.id);
  if (registers.length === 0) return null; // a school that doesn't take registers here, or a new term
  return {
    school: school.name,
    term: getCountry(school.country).terms[calendar.term] ?? "This term",
    line: attendanceLine(attendanceTotals(registers, student.id), name),
    days: registers.flatMap((r) => (r.marks[student.id] === "here" ? [] : [{ day: r.day, dayName: dateWords(r.day), mark: r.marks[student.id]! }])).reverse(),
  };
}

/** For the student themselves, or, with the child's name, for a parent the caller has already let in (`sight.school`). */
export async function attendanceOf(profileId: string, name?: string): Promise<Attendance[]> {
  if (!schoolsAvailable()) return [];
  const all = await Promise.all((await placesOf(profileId)).map(({ school, student }) => attendanceAt(school, student, name)));
  return all.filter((a) => a !== null);
}

export interface RegisterDue {
  classId: string;
  className: string;
  taken: boolean;
}
/** Today's registers for the classes this person is the class teacher of. None outside the term, or at a weekend unless one was taken. */
export async function registersDue(adultId: string): Promise<RegisterDue[]> {
  if (!schoolsAvailable()) return [];
  const [own, work] = await Promise.all([ownClasses(adultId), workplacesOf(adultId)]);
  const all = await Promise.all(
    own.map(async (c): Promise<RegisterDue | null> => {
      const school = work.find((w) => w.school.id === c.schoolId)?.school;
      if (!school?.calendar) return null;
      const today = todayIn(getCountry(school.country).timeZone);
      if (today < school.calendar.startsOn || today > school.calendar.endsOn) return null;
      const taken = (await forSchool(c.schoolId).registers({ classId: c.id, from: today, to: today })).length > 0;
      return taken || !isWeekend(today) ? { classId: c.id, className: c.name, taken } : null;
    }),
  );
  return all.filter((r) => r !== null);
}
