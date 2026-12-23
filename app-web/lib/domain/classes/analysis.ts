import { minutesUsed } from "./extra-time";
import { scoreOf } from "./paper";
import type { TestAttempt } from "./types";

/**
 * What a finished test says to the teacher. Every line carries the figures behind it, and nothing ranks the class: the
 * point is what to teach again and who to sit with.
 */
export interface Sitting {
  /** The class member's id, not a profile id. */
  memberId: string;
  name: string;
  /** Absent for a student who did not take it. */
  attempt?: { marks: Record<string, boolean>; answers: Record<string, string>; submittedAt: string } & Pick<TestAttempt, "startedAt" | "resumedAt" | "satMs" | "extraMinutes">;
  /** Set while a student has time left after the class's results are out. They have no mark yet and are not absent. */
  until?: string;
}

export interface TestQuestion {
  id: string;
  /** Its number on the teacher's copy. */
  number: number;
  subtopicId: string;
  /** Wrong option id -> the misconception it comes from, where the bank names one. */
  misconceptions?: Record<string, string>;
}

/** Below this a student is likely to be lost, not just rusty. Also the pass mark most schools print. */
export const LOW_PERCENT = 40;
/** A topic the class got less than half of is worth teaching again. */
export const RETEACH_PERCENT = 50;
const SHAKY_PERCENT = 65;
/** Well behind the rest even with a passing mark. */
const FAR_BEHIND = 20;
/** Fewer than this and "the class found it hard" would be about one or two people. */
const MIN_FOR_CLASS = 3;

export const BANDS = [
  { label: "Below 40%", from: 0, to: 39 },
  { label: "40–49%", from: 40, to: 49 },
  { label: "50–59%", from: 50, to: 59 },
  { label: "60–69%", from: 60, to: 69 },
  { label: "70% and up", from: 70, to: 100 },
] as const;

export interface StudentResult {
  memberId: string;
  name: string;
  right: number;
  total: number;
  percent: number;
  blank: number;
  minutes: number;
  /** Minutes the teacher added for this student; 0 for most. */
  extra: number;
}

export interface QuestionResult {
  id: string;
  number: number;
  subtopicId: string;
  right: number;
  taken: number;
  percent: number;
  blank: number;
  /** The wrong option chosen most, when at least two students chose it. */
  topWrong: { optionId: string; count: number; misconceptionId?: string } | null;
}

export interface TopicResult {
  subtopicId: string;
  right: number;
  answers: number;
  questions: number;
  percent: number;
}

export interface HelpNote {
  memberId: string;
  name: string;
  percent: number;
  reason: string;
}

export interface TestAnalysis {
  students: StudentResult[];
  absent: Array<{ memberId: string; name: string }>;
  /** Still working in extra time, left out of every figure until they finish. Soonest to end first. */
  working: Array<{ memberId: string; name: string; until: string }>;
  average: number;
  middle: number;
  highest: number;
  lowest: number;
  bands: number[];
  questions: QuestionResult[];
  missed: QuestionResult[];
  topics: TopicResult[];
  reteach: TopicResult[];
  shaky: TopicResult[];
  help: HelpNote[];
  /** More than half the class is low: it is the teaching, or the test, before it is any one student. */
  wholeClass: boolean;
}

const percentOf = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);
const byName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name, "en", { sensitivity: "base" });
const mean = (values: number[]) => (values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : 0);

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const half = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[half]! : Math.round((sorted[half - 1]! + sorted[half]!) / 2);
}

type Taken = Sitting & { attempt: NonNullable<Sitting["attempt"]> };

function studentResult({ memberId, name, attempt }: Taken): StudentResult {
  const blank = Object.keys(attempt.marks).filter((id) => !attempt.answers[id]).length;
  return { memberId, name, ...scoreOf(attempt.marks), blank, minutes: minutesUsed(attempt), extra: attempt.extraMinutes ?? 0 };
}

function questionResult(q: TestQuestion, taken: Taken[]): QuestionResult {
  const sat = taken.filter((t) => q.id in t.attempt.marks);
  const wrong = new Map<string, number>();
  let right = 0;
  let blank = 0;
  for (const { attempt } of sat) {
    const option = attempt.answers[q.id];
    if (attempt.marks[q.id]) right += 1;
    else if (!option) blank += 1;
    else wrong.set(option, (wrong.get(option) ?? 0) + 1);
  }
  const [top] = [...wrong.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const misconceptionId = top && q.misconceptions?.[top[0]];
  return {
    id: q.id,
    number: q.number,
    subtopicId: q.subtopicId,
    right,
    taken: sat.length,
    percent: percentOf(right, sat.length),
    blank,
    topWrong: top && top[1] >= 2 ? { optionId: top[0], count: top[1], ...(misconceptionId ? { misconceptionId } : {}) } : null,
  };
}

function topicResults(questions: QuestionResult[]): TopicResult[] {
  const topics = new Map<string, TopicResult>();
  for (const q of questions) {
    const t = topics.get(q.subtopicId) ?? { subtopicId: q.subtopicId, right: 0, answers: 0, questions: 0, percent: 0 };
    topics.set(q.subtopicId, { ...t, right: t.right + q.right, answers: t.answers + q.taken, questions: t.questions + 1 });
  }
  return [...topics.values()].map((t) => ({ ...t, percent: percentOf(t.right, t.answers) }));
}

/** The one subtopic that cost this student most, if there is a clear one. */
function costliest(attempt: Taken["attempt"], questions: TestQuestion[]): { subtopicId: string; right: number; total: number } | null {
  const tally = new Map<string, { subtopicId: string; right: number; total: number }>();
  for (const q of questions) {
    if (!(q.id in attempt.marks)) continue;
    const t = tally.get(q.subtopicId) ?? { subtopicId: q.subtopicId, right: 0, total: 0 };
    tally.set(q.subtopicId, { ...t, right: t.right + Number(attempt.marks[q.id]), total: t.total + 1 });
  }
  if (tally.size < 2) return null;
  const [worst] = [...tally.values()].filter((t) => t.total >= 2).sort((a, b) => b.total - b.right - (a.total - a.right) || a.right / a.total - b.right / b.total);
  return worst && worst.right / worst.total < 0.5 ? worst : null;
}

function helpFor(s: StudentResult, attempt: Taken["attempt"], average: number, questions: TestQuestion[], nameOf: (subtopicId: string) => string): HelpNote | null {
  const low = s.percent < LOW_PERCENT;
  const behind = s.percent <= average - FAR_BEHIND;
  const ranOut = s.blank >= 3 && s.blank * 3 >= s.total;
  if (!low && !behind && !ranOut) return null;
  const parts = [low ? `${s.right} of ${s.total} right.` : behind ? `${s.right} of ${s.total} right, well below the class average of ${average}%.` : `${s.right} of ${s.total} right.`];
  if (ranOut) parts.push(`Left ${s.blank} blank, so time or confidence may be the problem.`);
  else {
    const worst = costliest(attempt, questions);
    if (worst) parts.push(`Lost most on ${nameOf(worst.subtopicId)} (${worst.right} of ${worst.total}).`);
  }
  return { memberId: s.memberId, name: s.name, percent: s.percent, reason: parts.join(" ") };
}

export function analyseTest(sittings: Sitting[], questions: TestQuestion[], nameOf: (subtopicId: string) => string): TestAnalysis {
  const taken = sittings.filter((s): s is Taken => Boolean(s.attempt)).sort(byName);
  const students = taken.map(studentResult);
  const percents = students.map((s) => s.percent);
  const average = mean(percents);
  const results = questions.map((q) => questionResult(q, taken));
  const topics = topicResults(results).filter((t) => t.answers > 0).sort((a, b) => a.percent - b.percent);
  const low = percents.filter((p) => p < LOW_PERCENT).length;
  return {
    students,
    absent: sittings.filter((s) => !s.attempt && !s.until).map(({ memberId, name }) => ({ memberId, name })).sort(byName),
    working: sittings.flatMap(({ memberId, name, attempt, until }) => (!attempt && until ? [{ memberId, name, until }] : [])).sort((a, b) => a.until.localeCompare(b.until) || byName(a, b)),
    average,
    middle: median(percents),
    highest: percents.length ? Math.max(...percents) : 0,
    lowest: percents.length ? Math.min(...percents) : 0,
    bands: BANDS.map((b) => percents.filter((p) => p >= b.from && p <= b.to).length),
    questions: results,
    missed: results.filter((q) => q.taken > 0 && q.percent < 60 && q.taken - q.right >= 2).sort((a, b) => a.percent - b.percent || a.number - b.number).slice(0, 5),
    topics,
    reteach: topics.filter((t) => t.percent < RETEACH_PERCENT),
    shaky: topics.filter((t) => t.percent >= RETEACH_PERCENT && t.percent < SHAKY_PERCENT),
    help: students
      .flatMap((s, i) => helpFor(s, taken[i]!.attempt, average, questions, nameOf) ?? [])
      .sort((a, b) => a.percent - b.percent || byName(a, b)),
    wholeClass: students.length >= MIN_FOR_CLASS && low * 2 > students.length,
  };
}

const joined = (names: string[]) => (names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/** What the results say, in two or three plain sentences at the top of the sheet. */
export function leadWords(a: TestAnalysis, nameOf: (subtopicId: string) => string): string {
  if (a.students.length === 0) return a.working.length > 0 ? "Nobody has finished yet." : "Nobody took this test before it closed.";
  const again = a.reteach.slice(0, 2).map((t) => nameOf(t.subtopicId));
  if (a.wholeClass) return `More than half the class got below ${LOW_PERCENT}%, so this is about the topic rather than any one student. Go over ${again.length ? joined(again) : "it"} together before moving on.`;
  const level = a.average >= 70 ? "The class has this well." : a.average >= 50 ? "Most of the class is getting there." : "The class found this hard.";
  if (again.length > 0) return `${level} Teach ${joined(again)} again before moving on.`;
  const touch = a.shaky.slice(0, 2).map((t) => nameOf(t.subtopicId));
  return touch.length > 0 ? `${level} A few minutes on ${joined(touch)} would help.` : `${level} You can move on.`;
}
