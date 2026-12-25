import "server-only";
import { dayProblem, isDay, isWeekend, tally, type Tally } from "@/lib/domain/school-days/register";
import { momentIn } from "@/lib/domain/school-lists/when";
import { getCountry } from "@/lib/content/countries";
import { dateWords, todayIn } from "@/lib/domain/schools/calendar";
import type { SchoolPass } from "@/lib/server/schools/access";
import { namedClasses } from "@/lib/server/schools/view";

/* ------------------------------------------------ every class on one day, for administrators */

export interface ClassRegister {
  classId: string;
  name: string;
  classTeacher: string | null;
  students: number;
  taken: (Tally & { by: string; when: string }) | null;
}
export interface SchoolRegisters {
  day: string;
  dayName: string;
  isToday: boolean;
  problem: string | null;
  classes: ClassRegister[];
  before: string | null;
  after: string | null;
}

const shift = (day: string, by: number): string => {
  let at = Date.parse(`${day}T00:00:00Z`);
  do at += by * 86_400_000;
  while (isWeekend(new Date(at).toISOString().slice(0, 10)));
  return new Date(at).toISOString().slice(0, 10);
};

/** Which classes have taken a day's register, and how many were away. */
export async function schoolRegisters({ school, repo }: Pick<SchoolPass, "school" | "repo">, asked?: string): Promise<SchoolRegisters> {
  const { timeZone } = getCountry(school.country);
  const today = todayIn(timeZone);
  const day = isDay(asked) ? asked : today;
  const at = { calendar: school.calendar, today };
  const [classes, registers, staff, students] = await Promise.all([namedClasses(school, repo), repo.registers({ from: day, to: day }), repo.staff({ left: true }), repo.students()]);
  const nameOf = (id: string | null) => staff.find((s) => s.id === id)?.name ?? null;
  const open = (d: string) => (dayProblem(d, at) === null ? d : null);
  return {
    day,
    dayName: dateWords(day),
    isToday: day === today,
    problem: dayProblem(day, at),
    classes: classes.map((c) => {
      const r = registers.find((x) => x.classId === c.id);
      return {
        classId: c.id,
        name: c.name,
        classTeacher: nameOf(c.classTeacherId),
        students: students.filter((s) => s.classId === c.id).length,
        taken: r ? { ...tally(Object.values(r.marks)), by: nameOf(r.takenBy) ?? "Someone who has left", when: momentIn(r.takenAt, timeZone) } : null,
      };
    }),
    before: open(shift(day, -1)),
    after: open(shift(day, 1)),
  };
}
