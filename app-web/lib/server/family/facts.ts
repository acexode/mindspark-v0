import "server-only";
import { scopeSubjectForStudent } from "@/lib/content/courses";
import { getCountry } from "@/lib/content/countries";
import { getSubject } from "@/lib/content/loader";
import type { Subject } from "@/lib/content/schema";
import { STRONG, SURE_ANSWERS, weakest, type LessonStanding } from "@/lib/domain/family/subjects";
import type { ParentSight } from "@/lib/domain/family/sight";
import type { WeekFacts } from "@/lib/domain/family/week";
import { daysFrom, firstNameOf } from "@/lib/domain/family/words";
import { getRecord } from "@/lib/domain/mastery/mastery";
import type { School } from "@/lib/domain/schools/types";
import { localDate } from "@/lib/domain/student/activity";
import type { StudentProfile } from "@/lib/domain/student/types";
import { addDays } from "@/lib/domain/utme/evidence";
import type { AccountSummary } from "@/lib/server/auth/types";
import { readEvidence } from "@/lib/server/evidence/store";
import { placesOf } from "@/lib/server/schools/repo";
import { getUtmeContent } from "@/lib/content/utme";

/**
 * The facts a parent's pages are worded from. Read here and nowhere else, from the profile, the answers in the learning
 * log (ids and right or wrong, never anything typed) and the school's calendar.
 */
export interface Child {
  id: string;
  profile: StudentProfile;
  account: AccountSummary;
}

const WINDOW = 7;
/** A school that hasn't entered its new dates for this long is no guide to whether it is on holiday. */
const CALENDAR_GOES_STALE = 75;

/** The student's own subjects, with only the lessons their class has. */
export function subjectsOf(profile: StudentProfile): Subject[] {
  return profile.selectedSubjectIds.flatMap((id) => {
    const subject = getSubject(id);
    return subject ? [scopeSubjectForStudent(subject, profile.classLevel, profile.educationLevel)] : [];
  });
}

interface Lesson extends LessonStanding {
  id: string;
  last: string | null;
}
export function lessonsOf(subject: Subject, profile: StudentProfile): { total: number; practised: Lesson[] } {
  const all = subject.topics.flatMap((t) => t.subtopics);
  const practised = all.flatMap(({ id, name }) => {
    const record = getRecord(profile.mastery, id);
    return record.evidenceCount > 0 ? [{ id, name, score: record.score, answers: record.evidenceCount, last: record.lastPractisedAt }] : [];
  });
  return { total: all.length, practised };
}

/** "SS2", "Year 2": the country's own name for the class. */
export function classLabel(profile: StudentProfile, country?: string): string {
  return getCountry(country).classes.find((c) => c.id === profile.classLevel)?.name ?? profile.classLevel.replace("Year", "Year ");
}

/** The approved school a child is on the list of now, if any. */
export async function schoolOf(childId: string): Promise<School | null> {
  return (await placesOf(childId)).find(({ school }) => school.status === "approved")?.school ?? null;
}

export function onHoliday(school: Pick<School, "calendar"> | null, today: string): boolean {
  const calendar = school?.calendar;
  if (!calendar) return false;
  if (today > calendar.endsOn) return daysFrom(calendar.endsOn, today) <= CALENDAR_GOES_STALE;
  return today < calendar.startsOn && daysFrom(today, calendar.startsOn) <= CALENDAR_GOES_STALE;
}

const studied = (day: { answered: number; lessons: number } | undefined) => Boolean(day && (day.answered > 0 || day.lessons > 0));

export function studyDays(profile: StudentProfile, today: string, count: number): Array<{ date: string; studied: boolean }> {
  return Array.from({ length: count }, (_, i) => {
    const date = addDays(today, i - count + 1);
    return { date, studied: studied(profile.activity[date]) };
  });
}

async function topicFacts({ id, profile }: Child, today: string): Promise<NonNullable<WeekFacts["topics"]>> {
  const since = addDays(today, 1 - WINDOW);
  const lessons = subjectsOf(profile).flatMap((s) => lessonsOf(s, profile).practised);
  const recent = lessons.filter((l) => l.last && localDate(new Date(l.last)) >= since);
  const strong = recent.filter((l) => l.answers >= SURE_ANSWERS && l.score >= STRONG).sort((a, b) => b.score - a.score);
  const answered = new Map<string, number>();
  if (strong.length > 0) {
    for (const e of await readEvidence(id, { since: `${since}T00:00:00.000Z`, kinds: ["answer"] })) if (e.k === "answer") answered.set(e.sub, (answered.get(e.sub) ?? 0) + 1);
  }
  // "Finished" only when every answer that lesson has was given this week. Otherwise it was known before.
  const isNew = (l: Lesson) => (answered.get(l.id) ?? 0) >= l.answers;
  return {
    finished: strong.filter(isNew).map((l) => l.name),
    wentWell: strong.filter((l) => !isNew(l)).map((l) => l.name),
    needsWork: weakest(recent) ?? weakest(lessons),
  };
}

export async function weekFacts(child: Child, sight: ParentSight, school: School | null, today = localDate()): Promise<WeekFacts> {
  const { profile, account } = child;
  const active = Object.entries(profile.activity).filter(([, day]) => studied(day)).map(([date]) => date).sort();
  const week = studyDays(profile, today, WINDOW).filter((d) => d.studied);
  // Older than the daily log goes back: the lessons themselves remember when they were last practised.
  const practised = Object.values(profile.mastery).flatMap((r) => (r.evidenceCount > 0 && r.lastPractisedAt ? [localDate(new Date(r.lastPractisedAt))] : [])).sort();
  const last = active.at(-1) ?? practised.at(-1) ?? null;
  return {
    name: firstNameOf(profile.preferredName),
    today,
    days: sight.studyDays ? { studied: week.length, answered: week.reduce((n, d) => n + (profile.activity[d.date]?.answered ?? 0), 0), last } : null,
    topics: sight.report ? await topicFacts(child, today) : null,
    // A new account that brought older progress with it isn't in its first week.
    isNew: daysFrom(localDate(new Date(account.createdAt)), today) < WINDOW && !active.some((date) => date <= addDays(today, -WINDOW)),
    waitingToLogIn: account.temporaryPassword,
    onHoliday: onHoliday(school, today),
    exam: sight.report && profile.utme?.examDate ? { name: getUtmeContent().exam?.name ?? "exam", date: profile.utme.examDate } : null,
  };
}
