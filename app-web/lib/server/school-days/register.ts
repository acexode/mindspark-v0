import "server-only";
import { getCountry } from "@/lib/content/countries";
import { attendanceTotals, daysOf } from "@/lib/domain/school-days/count";
import { changesIn, changeSaid, dayProblem, filledInSaid, isDay, isWeekend, rosterOf, tally, usualDays, type Tally } from "@/lib/domain/school-days/register";
import type { DayMark, Register } from "@/lib/domain/school-days/types";
import type { AttendanceTotals } from "@/lib/domain/school-results/types";
import { momentIn } from "@/lib/domain/school-lists/when";
import { dateWords, todayIn } from "@/lib/domain/schools/calendar";
import type { SchoolClass, SchoolStudent } from "@/lib/domain/schools/types";
import type { SchoolPass } from "@/lib/server/schools/access";
import { record } from "@/lib/server/schools/log";
import { allOrNothing, lockSchool, Refused, type Outcome } from "@/lib/server/schools/outcome";
import { classNameIn } from "@/lib/server/schools/view";

/** One class's register for one day, as the person taking it sees it: names from the list and nothing about anyone's learning. */
export interface RegisterDay {
  schoolId: string;
  classId: string;
  className: string;
  day: string;
  dayName: string;
  isToday: boolean;
  weekend: boolean;
  /** Why none can be taken for this day, or null. */
  problem: string | null;
  /** `at` is sent back when it is changed, so two people can't overwrite each other unseen. */
  taken: { by: string; when: string; at: string } | null;
  rows: Array<{ id: string; name: string; mark: DayMark; added: boolean }>;
}
type Target = Pick<SchoolPass, "school" | "repo"> & { klass: SchoolClass };

const clockOf = ({ school }: Pick<SchoolPass, "school">) => {
  const { timeZone } = getCountry(school.country);
  return { timeZone, today: todayIn(timeZone), dayOf: (iso: string) => todayIn(timeZone, Date.parse(iso)) };
};
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "en", { sensitivity: "base" });

async function readDay({ repo, klass }: Target, day: string): Promise<{ taken: Register | null; students: SchoolStudent[] }> {
  const [[taken], students] = await Promise.all([repo.registers({ classId: klass.id, from: day, to: day }), repo.students({ left: true })]);
  return { taken: taken ?? null, students };
}

export async function registerDay(pass: Target, asked?: string): Promise<RegisterDay> {
  const { school, repo, klass } = pass;
  const { timeZone, today, dayOf } = clockOf(pass);
  const day = isDay(asked) ? asked : today;
  const problem = dayProblem(day, { calendar: school.calendar, today });
  const { taken, students } = await readDay(pass, day);
  const names = new Map(students.map((s) => [s.id, s.name]));
  const by = taken ? (await repo.staffById(taken.takenBy))?.name : undefined;
  return {
    schoolId: school.id,
    classId: klass.id,
    className: classNameIn(school, klass),
    day,
    dayName: dateWords(day),
    isToday: day === today,
    weekend: isWeekend(day),
    problem,
    taken: taken && { by: by ?? "Someone who has left", when: momentIn(taken.takenAt, timeZone), at: taken.takenAt },
    rows: problem && !taken ? [] : rosterOf({ day, today, classId: klass.id, taken, students, dayOf })
      .map((id) => ({ id, name: names.get(id) ?? "A student", mark: taken?.marks[id] ?? "here", added: Boolean(taken && !taken.marks[id]) }))
      .sort(byName),
  };
}

export interface RegisterInput {
  day: string;
  marks: Record<string, DayMark>;
  /** When the register on the screen was taken, or null if there was none. */
  seen: string | null;
  /** They were told it is a weekend and meant it. */
  weekend: boolean;
}

/** Saves the whole register, or says why not. A change on a later day is written in the school's record, in the same transaction. */
export async function saveRegister(pass: SchoolPass & { klass: SchoolClass }, input: RegisterInput): Promise<Outcome> {
  const { school, repo, klass, staff, adult } = pass;
  const { today, dayOf } = clockOf(pass);
  const { day } = input;
  if (!isDay(day)) return { ok: false, message: "Choose a day." };
  const problem = dayProblem(day, { calendar: school.calendar, today });
  if (problem) return { ok: false, message: problem };
  if (isWeekend(day) && !input.weekend) return { ok: false, message: `${dateWords(day)} is a weekend. Say that school was open, then save.` };
  return allOrNothing(async () => {
    await lockSchool(school.id);
    const { taken, students } = await readDay(pass, day);
    if ((taken?.takenAt ?? null) !== input.seen) throw new Refused(taken ? `${(await repo.staffById(taken.takenBy))?.name ?? "Somebody else"} saved this register while you had it open. Open it again to see theirs.` : "This register has changed since you opened it. Open it again.");
    const names = new Map(students.map((s) => [s.id, s.name]));
    const nameOf = (id: string) => names.get(id) ?? "A student";
    const roster = rosterOf({ day, today, classId: klass.id, taken, students, dayOf });
    if (roster.length === 0) throw new Refused("Nobody is on this class's list yet, so there is no register to take.");
    const unseen = roster.filter((id) => !Object.hasOwn(input.marks, id));
    if (unseen.length === 1) throw new Refused(`${nameOf(unseen[0]!)} has joined the class since you opened this. Open it again: what you marked stays.`);
    if (unseen.length > 1) throw new Refused(`${unseen.length} students have joined the class since you opened this. Open it again: what you marked stays.`);
    const marks = Object.fromEntries(roster.map((id) => [id, input.marks[id]!]));
    const changes = changesIn(taken?.marks ?? {}, marks);
    if (taken && changes.length === 0) return {};
    await repo.putRegister({ classId: klass.id, day, marks, takenBy: staff.id });
    if (day !== today) {
      const className = classNameIn(school, klass);
      const said = taken ? changeSaid(className, day, changes, nameOf) : filledInSaid(className, day, tally(Object.values(marks)));
      await record({ action: "register-changed", said, actor: { id: adult.id, name: staff.name }, schoolId: school.id });
    }
    return {};
  });
}

/* ------------------------------------------------ the term so far */

export interface RegisterTerm {
  days: Array<{ day: string; dayName: string; taken: (Tally & { by: string }) | null }>;
  students: Array<{ id: string; name: string } & AttendanceTotals>;
}

/** Every day a register was or could have been taken, and each student's own count. Null while the term has no dates. */
export async function registerTerm(pass: Target): Promise<RegisterTerm | null> {
  const { school, repo, klass } = pass;
  if (!school.calendar) return null;
  const { today } = clockOf(pass);
  const { startsOn: from, endsOn: to } = school.calendar;
  const [all, staff, students] = await Promise.all([repo.registers({ from, to }), repo.staff({ left: true }), repo.students({ classId: klass.id })]);
  const own = new Map(all.filter((r) => r.classId === klass.id).map((r) => [r.day, r]));
  const names = new Map(staff.map((s) => [s.id, s.name]));
  const days = [...new Set([...usualDays(school.calendar, today), ...own.keys()])].sort().reverse();
  return {
    days: days.map((day) => {
      const r = own.get(day);
      return { day, dayName: dateWords(day), taken: r ? { ...tally(Object.values(r.marks)), by: names.get(r.takenBy) ?? "Someone who has left" } : null };
    }),
    students: students.map((s) => ({ id: s.id, name: s.name, ...attendanceTotals(daysOf(all, s.id), s.id) })).sort((a, b) => b.absent - a.absent || b.late - a.late || byName(a, b)),
  };
}
