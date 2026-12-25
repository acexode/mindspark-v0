import { plural } from "@/lib/domain/classes/labels";
import { BEHIND, MIN_STUDENTS, type ClassTopic } from "@/lib/domain/school-lists/learning";
import type { Attention } from "@/lib/domain/schools/attention";
import { listWords } from "@/lib/domain/schools/staff-rules";
import type { SchoolCalendar } from "@/lib/domain/schools/types";
import type { ActivityLog } from "@/lib/domain/student/activity";
import { isWeekend, type Tally } from "./register";

/**
 * What the head's page is made of (docs/schools-design.md §6.4). Totals by class and year group, from students who agreed to
 * share, and never a figure from fewer than MIN_STUDENTS of them. No name of a student ever reaches this file.
 */

export const WEEK = 7;
const DAY_MS = 86_400_000;
const back = (day: string, by: number) => new Date(Date.parse(`${day}T00:00:00Z`) - by * DAY_MS).toISOString().slice(0, 10);

export interface Usage {
  /** How many studied at all in the last seven days, of how many who share. */
  studied: number;
  of: number;
  /** Questions answered in those days for each student who shares. */
  answers: number;
}
export function usageOf(logs: readonly ActivityLog[], today: string): Usage | null {
  if (logs.length < MIN_STUDENTS) return null;
  const since = back(today, WEEK - 1);
  const weeks = logs.map((log) => Object.entries(log).filter(([day]) => day >= since && day <= today).map(([, d]) => d));
  return {
    studied: weeks.filter((w) => w.some((d) => d.answered > 0 || d.lessons > 0)).length,
    of: logs.length,
    answers: Math.round(weeks.flat().reduce((n, d) => n + d.answered, 0) / logs.length),
  };
}

export interface HardTopic {
  levelId: string;
  subject: string;
  topic: string;
  behind: number;
  counted: number;
}
const A_LEVEL = 3;
const IN_ALL = 9;

/** The topics a whole year group finds hard: its figure is low, or at least half of those who practised it are behind. Hardest first. */
export function hardTopics(years: ReadonlyArray<{ levelId: string; subjects: ReadonlyArray<{ subject: string; topics: readonly ClassTopic[] }> }>): HardTopic[] {
  const share = (t: Pick<HardTopic, "behind" | "counted">) => t.behind / t.counted;
  const all = years.flatMap(({ levelId, subjects }) =>
    subjects
      .flatMap(({ subject, topics }) => topics.filter((t) => t.counted >= MIN_STUDENTS && t.score !== null && (t.score < BEHIND || t.behind * 2 >= t.counted)).map((t): HardTopic => ({ levelId, subject, topic: t.name, behind: t.behind, counted: t.counted })))
      .sort((a, b) => share(b) - share(a) || b.counted - a.counted)
      .slice(0, A_LEVEL),
  );
  const kept = new Set([...all].sort((a, b) => share(b) - share(a) || b.counted - a.counted).slice(0, IN_ALL));
  return all.filter((t) => kept.has(t));
}

/* ------------------------------------------------ what wants doing */

export interface HeadClass {
  id: string;
  name: string;
  students: number;
  register: Tally | null;
  usage: Usage | null;
}
interface Facts {
  classes: readonly HeadClass[];
  calendar: SchoolCalendar | null;
  today: string;
  /** The hour on the school's own clock. */
  hour: number;
  /** A register was taken for some class in the last two weeks: the school keeps them here. */
  keepsRegisters: boolean;
}
/** Registers are taken first thing. Before this hour a missing one is not news. */
export const REGISTERS_BY = 10;
const some = (names: readonly string[], most = 3) => (names.length <= most ? listWords(names) : `${names.slice(0, most).join(", ")} and ${names.length - most} more`);

export function daysAttention({ classes, calendar, today, hour, keepsRegisters }: Facts): Attention[] {
  if (!calendar || today < calendar.startsOn || today > calendar.endsOn) return [];
  const items: Attention[] = [];
  const withStudents = classes.filter((c) => c.students > 0);
  const missing = withStudents.filter((c) => !c.register);
  if (keepsRegisters && hour >= REGISTERS_BY && !isWeekend(today) && missing.length > 0) {
    const none = missing.length === withStudents.length;
    items.push({
      id: "registers",
      title: none ? "No register has been taken today" : missing.length === 1 ? `${missing[0]!.name}'s register hasn't been taken today` : `${missing.length} registers haven't been taken today`,
      why: none ? "If school is closed today, there is nothing to do." : missing.length === 1 ? "Every other class has taken theirs." : `${some(missing.map((c) => c.name))}.`,
      to: "/registers",
      action: "See registers",
    });
  }
  const quiet = today >= back(calendar.startsOn, -WEEK) ? withStudents.filter((c) => c.usage?.studied === 0) : [];
  if (quiet.length > 0)
    items.push({
      id: "quiet",
      title: quiet.length === 1 ? `Nobody in ${quiet[0]!.name} has studied here this week` : `${plural(quiet.length, "class", "classes")} haven't studied here this week`,
      why: `${quiet.length === 1 ? "" : `${some(quiet.map((c) => c.name))}. `}A short class test is an easy way to start them.`,
      to: quiet.length === 1 ? `/students/learning?class=${quiet[0]!.id}` : "/students/learning",
      action: quiet.length === 1 ? "See the class" : "See classes",
    });
  return items;
}
