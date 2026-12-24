import "server-only";
import { getPrivacyNotice } from "@/lib/content/legal";
import { cgpaTrail, semesterLabel } from "@/lib/domain/academic-planning/gpa";
import { reportForParent } from "@/lib/domain/family/report";
import { parentSight, seesNothing, type ParentSight } from "@/lib/domain/family/sight";
import { subjectWords, type SubjectWords } from "@/lib/domain/family/subjects";
import { weekWords, type WeekWords } from "@/lib/domain/family/week";
import { firstNameOf } from "@/lib/domain/family/words";
import type { PatternsReport } from "@/lib/domain/report/patterns";
import type { ReportData, SchoolBranding, SsceReport, UtmeReport } from "@/lib/domain/report/types";
import type { Adult } from "@/lib/domain/adults/types";
import type { Guardian } from "@/lib/domain/schools/types";
import { localDate } from "@/lib/domain/student/activity";
import { scaleOf } from "@/lib/server/academics/service";
import { childrenOf } from "@/lib/server/adults/guardians";
import { accountForProfile } from "@/lib/server/auth";
import { myClasses } from "@/lib/server/classes/sitting";
import { readCalibration } from "@/lib/server/confidence/calibration";
import { readProfileById } from "@/lib/server/profile/store";
import { buildReport } from "@/lib/server/report/view";
import { classLabel, lessonsOf, schoolOf, studyDays, subjectsOf, weekFacts, type Child } from "./facts";

/**
 * What a parent's browser is sent about a child. Each function names every field it passes on, and first asks what this
 * parent may see. Tutor chats, homework, notes, boards and interviews are not loaded here at all.
 */
export type ConsentState = "given" | "due" | "not-needed";

/** Whether this parent has agreed to today's notice for the child. A university student agrees for themselves. */
export function consentState(link: Pick<Guardian, "consent">, sight: ParentSight): ConsentState {
  if (!sight.care) return "not-needed";
  return link.consent && link.consent.noticeVersion >= getPrivacyNotice().version ? "given" : "due";
}

export interface ChildCard {
  id: string;
  /** First name. */
  name: string;
  /** "SS2, Unity College". */
  place: string;
  week: WeekWords | null;
  consent: ConsentState;
  /** A university student who has not ticked anything yet. */
  sharesNothing: boolean;
  university: boolean;
}

type Link = Pick<Guardian, "childId" | "shares" | "consent">;

async function cardOf(child: Child, link: Link, country: string | undefined, today: string): Promise<ChildCard> {
  const { profile } = child;
  const sight = parentSight(profile.educationLevel, link.shares);
  const school = await schoolOf(child.id);
  return {
    id: child.id,
    name: firstNameOf(profile.preferredName),
    place: [classLabel(profile, school?.country ?? country), school?.name].filter(Boolean).join(", "),
    week: weekWords(await weekFacts(child, sight, school, today)),
    consent: consentState(link, sight),
    sharesNothing: seesNothing(sight),
    university: profile.educationLevel === "undergraduate",
  };
}

/** The children of this adult, in the order they were linked. Each card is worked out alone: nothing ranks or compares them. */
export async function familyCards(adult: Pick<Adult, "id" | "country">, today = localDate()): Promise<ChildCard[]> {
  const cards = await Promise.all(
    (await childrenOf(adult.id)).map(async (link) => {
      const [profile, account] = await Promise.all([readProfileById(link.childId), accountForProfile(link.childId)]);
      return profile && account ? cardOf({ id: link.childId, profile, account }, link, adult.country, today) : null;
    }),
  );
  return cards.filter((c) => c !== null);
}

export interface ClassTestLine {
  title: string;
  subject: string;
  closedAt: string;
  right: number;
  total: number;
}

export interface ChildView extends ChildCard {
  sight: ParentSight;
  /** The last four weeks, oldest first, starting on a Monday. */
  days: { cells: Array<{ date: string; studied: boolean; future: boolean }>; studied: number; of: number } | null;
  subjects: { going: SubjectWords[]; notStarted: string[] } | null;
  utme: UtmeReport | null;
  ssce: SsceReport | null;
  patterns: PatternsReport | null;
  tests: ClassTestLine[];
  results: { line: string; semesters: Array<{ label: string; gpa: string }> } | null;
}

const WEEKS = 4;
const TESTS_SHOWN = 8;

function daysView({ profile }: Child, today: string): NonNullable<ChildView["days"]> {
  const weekday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
  const past = studyDays(profile, today, (WEEKS - 1) * 7 + weekday + 1);
  const rest = Array.from({ length: 6 - weekday }, () => ({ date: "", studied: false, future: true }));
  return { cells: [...past.map((d) => ({ ...d, future: false })), ...rest], studied: past.filter((d) => d.studied).length, of: past.length };
}

/** Only tests that have closed and were marked. A test the student missed isn't listed: that is between them and the teacher. */
async function testsOf(childId: string): Promise<ClassTestLine[]> {
  const tests = (await myClasses(childId)).flatMap((c) => c.tests);
  return tests
    .flatMap((t) => (t.state === "closed" && t.score ? [{ title: t.title, subject: t.subject, closedAt: t.closesAt, right: t.score.right, total: t.score.total }] : []))
    .sort((a, b) => b.closedAt.localeCompare(a.closedAt))
    .slice(0, TESTS_SHOWN);
}

function resultsView({ profile }: Child, line: string | null | undefined): ChildView["results"] {
  if (!line) return null;
  if (profile.educationLevel !== "undergraduate" || !profile.academics) return { line, semesters: [] };
  const { semesters } = profile.academics;
  const scale = scaleOf(profile.academics, profile);
  if (!scale) return { line, semesters: [] };
  const trail = cgpaTrail(semesters, scale);
  return {
    line,
    semesters: semesters.flatMap((s) => {
      const gpa = trail.find((t) => t.semesterId === s.id)?.gpa;
      return gpa === null || gpa === undefined ? [] : [{ label: semesterLabel(s), gpa: gpa.toFixed(2) }];
    }),
  };
}

export async function childView(child: Child, link: Link, country?: string, today = localDate()): Promise<ChildView> {
  const { profile } = child;
  const card = await cardOf(child, link, country, today);
  const sight = parentSight(profile.educationLevel, link.shares);
  const full = sight.report || sight.results ? buildReport(profile, today) : null;
  const subjects = sight.report ? subjectsOf(profile).map((s) => ({ name: s.courseCode ?? s.name, words: wordsFor(s, child) })) : null;
  return {
    ...card,
    sight,
    days: sight.studyDays ? daysView(child, today) : null,
    subjects: subjects && { going: subjects.flatMap((s) => s.words ?? []), notStarted: subjects.filter((s) => !s.words).map((s) => s.name) },
    utme: sight.report ? (full?.utme ?? null) : null,
    ssce: sight.report ? (full?.ssce ?? null) : null,
    patterns: sight.report ? (full?.patterns ?? null) : null,
    tests: sight.classTests ? await testsOf(child.id) : [],
    results: sight.results ? resultsView(child, full?.schoolResults) : null,
  };
}

function wordsFor(subject: ReturnType<typeof subjectsOf>[number], { profile }: Child): SubjectWords | null {
  const { total, practised } = lessonsOf(subject, profile);
  return subjectWords({ id: subject.id, name: subject.courseCode ?? subject.name, total, lessons: practised.map(({ name, score, answers }) => ({ name, score, answers })) });
}

/** The printable report, or null when this parent may not have it. */
export async function childReport(child: Child, link: Pick<Guardian, "shares">, today = localDate()): Promise<{ data: ReportData; school: SchoolBranding | null } | null> {
  const sight = parentSight(child.profile.educationLevel, link.shares);
  if (!sight.report) return null;
  const data = reportForParent(buildReport(child.profile, today, await readCalibration(child.id)), sight);
  return data && { data, school: child.profile.school ?? null };
}
