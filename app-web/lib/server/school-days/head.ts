import "server-only";
import { getCountry } from "@/lib/content/countries";
import { daysAttention, hardTopics, usageOf, type HardTopic, type HeadClass } from "@/lib/domain/school-days/head";
import { tally } from "@/lib/domain/school-days/register";
import { classTopics, withoutNames, type Learner } from "@/lib/domain/school-lists/learning";
import { todayIn } from "@/lib/domain/schools/calendar";
import type { Attention } from "@/lib/domain/schools/attention";
import { localDate } from "@/lib/domain/student/activity";
import { activityOf } from "@/lib/server/school-lists/facts";
import { learnersOf, readinessOf, readinessTotals, sharing, topicsFor, type ReadyTotals } from "@/lib/server/school-lists/learning";
import type { SchoolPass } from "@/lib/server/schools/access";
import { namedClasses } from "@/lib/server/schools/view";

/** The head's page: an administrator's, so totals only (`whole-school` in lib/domain/schools/sight.ts). Names stay behind here. */
type School = Pick<SchoolPass, "school" | "repo" | "staff">;

const TWO_WEEKS = 14 * 86_400_000;

export async function headToday({ school, repo, staff }: School, now = Date.now()): Promise<{ classes: HeadClass[]; needs: Attention[] }> {
  if (school.status !== "approved" || !staff.admin) return { classes: [], needs: [] };
  const { timeZone } = getCountry(school.country);
  const today = todayIn(timeZone, now);
  const [named, students, registers] = await Promise.all([namedClasses(school, repo), repo.students(), repo.registers({ from: todayIn(timeZone, now - TWO_WEEKS), to: today })]);
  const agreed = sharing(students);
  const activity = await activityOf(agreed.map((s) => s.profileId));
  const classes = named.map((c): HeadClass => {
    const register = registers.find((r) => r.classId === c.id && r.day === today);
    return {
      id: c.id,
      name: c.name,
      students: students.filter((s) => s.classId === c.id).length,
      register: register ? tally(Object.values(register.marks)) : null,
      usage: usageOf(agreed.filter((s) => s.classId === c.id).map((s) => activity.get(s.profileId) ?? {}), localDate(new Date(now))),
    };
  });
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone }).format(now));
  return { classes, needs: daysAttention({ classes, calendar: school.calendar, today, hour, keepsRegisters: registers.length > 0 }) };
}

export interface HeadLearning {
  hard: Array<HardTopic & { level: string }>;
  /** The exam classes with at least one student sharing. */
  exams: Array<{ id: string; name: string; sharing: number } & ReadyTotals>;
}

/** Slower to work out, so the page shows it when it is ready. */
export async function headLearning({ school, repo, staff }: School): Promise<HeadLearning> {
  if (school.status !== "approved" || !staff.admin) return { hard: [], exams: [] };
  const country = getCountry(school.country);
  const [classes, students, teaching] = await Promise.all([namedClasses(school, repo), repo.students(), repo.teaching()]);
  const agreed = sharing(students);
  const learners = new Map<string, Learner>((await learnersOf(agreed)).map((l) => [l.id, l]));
  const inClasses = (ids: ReadonlySet<string>) => agreed.filter((s) => s.classId && ids.has(s.classId));

  const years = country.classes.map(({ id: levelId }) => {
    const ids = new Set(classes.filter((c) => c.level === levelId).map((c) => c.id));
    const theirs = inClasses(ids).flatMap((s) => learners.get(s.id) ?? []);
    const taken = school.subjects.filter((s) => s.subjectId && teaching.some((t) => ids.has(t.classId) && t.subjectKey === s.key));
    return { levelId, subjects: taken.map((s) => ({ subject: s.name, topics: withoutNames(classTopics(topicsFor(s.subjectId!, levelId), theirs)) })) };
  });
  const exams = await Promise.all(
    classes.map(async (c) => {
      const theirs = inClasses(new Set([c.id]));
      const ready = theirs.length > 0 ? await readinessOf(c, theirs) : null;
      return ready && { id: c.id, name: c.name, sharing: theirs.length, ...readinessTotals(ready) };
    }),
  );
  const levelName = new Map(country.classes.map((c) => [c.id, c.name]));
  return { hard: hardTopics(years).map((h) => ({ ...h, level: levelName.get(h.levelId) ?? h.levelId })), exams: exams.filter((e) => e !== null) };
}
