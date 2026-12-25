import { plural } from "@/lib/domain/classes/labels";
import { dateWords } from "@/lib/domain/schools/calendar";
import type { SchoolCalendar, SchoolStudent } from "@/lib/domain/schools/types";
import type { DayMark, Register } from "./types";

/** Taking the register: everyone starts as here, and a tap moves a name on to late, then absent, then back. */
export const NEXT_MARK: Record<DayMark, DayMark> = { here: "late", late: "absent", absent: "here" };
export const MARK_WORDS: Record<DayMark, string> = { here: "Here", late: "Late", absent: "Absent" };

export interface Tally {
  here: number;
  late: number;
  absent: number;
}
export function tally(marks: Iterable<DayMark>): Tally {
  const n: Tally = { here: 0, late: 0, absent: 0 };
  for (const m of marks) n[m] += 1;
  return n;
}
/** "3 absent, 1 late, 56 here". Late are in school too, but are said apart. */
export const tallyWords = (n: Tally): string => `${n.absent} absent, ${n.late} late, ${n.here} here`;

/* ------------------------------------------------ which days */

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const time = (day: string) => Date.parse(`${day}T00:00:00Z`);
export const isDay = (value: unknown): value is string => typeof value === "string" && DAY.test(value) && new Date(time(value) || 0).toISOString().startsWith(value);
export const isWeekend = (day: string): boolean => [0, 6].includes(new Date(time(day)).getUTCDay());

/** Why no register can be taken for this day, or null. `today` is the school's own. */
export function dayProblem(day: string, { calendar, today }: { calendar: SchoolCalendar | null; today: string }): string | null {
  if (!calendar) return "Registers need the term's first and last day, and your school hasn't set them yet. An administrator does that under School, then Calendar.";
  if (day > today) return "That day hasn't come yet.";
  if (day < calendar.startsOn) return day === today ? `The term starts on ${dateWords(calendar.startsOn)}. You can take the register from then.` : `That day is before the term, which started on ${dateWords(calendar.startsOn)}.`;
  if (day > calendar.endsOn) return `The term ended on ${dateWords(calendar.endsOn)}. An administrator sets the next one under School, then Calendar.`;
  return null;
}

/** The days of the term so far that a school is usually open, newest first. */
export function usualDays(calendar: SchoolCalendar, today: string): string[] {
  const days: string[] = [];
  const last = Math.min(time(today), time(calendar.endsOn));
  for (let at = time(calendar.startsOn); at <= last; at += 86_400_000) {
    const day = new Date(at).toISOString().slice(0, 10);
    if (!isWeekend(day)) days.push(day);
  }
  return days.reverse();
}

/* ------------------------------------------------ who is on it */

type Listed = Pick<SchoolStudent, "id" | "classId" | "leftAt" | "createdAt">;

/**
 * Whose names a day's register has. One already taken keeps the names it was taken with, whoever has moved or left since;
 * today's also gets anyone added to the class after it was taken. A day being filled in later leaves out those who joined
 * after it, unless the whole list was typed in after it.
 */
export function rosterOf({ day, today, classId, taken, students, dayOf }: { day: string; today: string; classId: string; taken: Pick<Register, "marks"> | null; students: readonly Listed[]; dayOf: (iso: string) => string }): string[] {
  const now = students.filter((s) => s.classId === classId && !s.leftAt);
  if (taken) {
    const kept = Object.keys(taken.marks);
    return day === today ? [...new Set([...kept, ...now.map((s) => s.id)])] : kept;
  }
  if (day === today) return now.map((s) => s.id);
  const then = now.filter((s) => dayOf(s.createdAt) <= day);
  return (then.length > 0 ? then : now).map((s) => s.id);
}

/* ------------------------------------------------ what changed */

export interface Change {
  id: string;
  from: DayMark | null;
  to: DayMark;
}
export function changesIn(before: Readonly<Record<string, DayMark>>, after: Readonly<Record<string, DayMark>>): Change[] {
  return Object.entries(after).flatMap(([id, to]) => (before[id] === to ? [] : [{ id, from: before[id] ?? null, to }]));
}

const NAMED = 6;
/** For the school's record: "Changed SS2 Gold's register for Mon 5 Oct 2026. Ada Obi: absent to late." */
export function changeSaid(className: string, day: string, changes: readonly Change[], nameOf: (id: string) => string): string {
  const said = changes.slice(0, NAMED).map((c) => `${nameOf(c.id)}: ${c.from ? `${MARK_WORDS[c.from].toLowerCase()} to ` : ""}${MARK_WORDS[c.to].toLowerCase()}`);
  const more = changes.length > NAMED ? `, and ${changes.length - NAMED} more` : "";
  return `Changed ${className}'s register for ${dateWords(day)}. ${said.join("; ")}${more}.`;
}
export const filledInSaid = (className: string, day: string, n: Tally): string => `Filled in ${className}'s register for ${dateWords(day)} afterwards: ${tallyWords(n)}.`;

/* ------------------------------------------------ what a student or parent is told */

export interface AttendanceDay {
  day: string;
  mark: DayMark;
}
/** "In school on 41 of 43 days this term. Late 2 times." */
export function attendanceLine(totals: { opened: number; present: number; late: number }, name?: string): string {
  if (totals.opened === 0) return "No register has been taken yet this term.";
  const who = name ? `${name} was in school` : "You were in school";
  const days = totals.present === totals.opened ? (totals.opened === 1 ? "on the one day" : `on all ${totals.opened} days`) : `on ${totals.present} of the ${plural(totals.opened, "day")}`;
  const late = totals.late === 0 ? "" : ` Late ${totals.late === 1 ? "once" : totals.late === 2 ? "twice" : `${totals.late} times`}.`;
  return `${who} ${days} the register was taken this term.${late}`;
}
