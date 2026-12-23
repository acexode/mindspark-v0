import "server-only";
import { getMisconception, getSubtopic } from "@/lib/content/loader";
import type { Question } from "@/lib/content/schema";
import { analyseTest, type Sitting, type TestAnalysis } from "@/lib/domain/classes/analysis";
import { overviewOf, type ClassOverview } from "@/lib/domain/classes/overview";
import { attemptStatus } from "@/lib/domain/classes/extra-time";
import { attemptEnd, closesFor, testState } from "@/lib/domain/classes/schedule";
import type { ClassMember, ClassRoom, ClassTest, TestAttempt } from "@/lib/domain/classes/types";
import { questionsFor } from "./bank";
import { finished } from "./settle";
import { classRepo } from "./store";

/** What a teacher's result pages are built from. Only current members, only this class's tests, only the joined name. */

/** A member counts for a test if they were in before it closed, or sat it (and have since left and come back). */
export function sittingsOf(test: ClassTest, members: ClassMember[], attempts: TestAttempt[], now: number): Sitting[] {
  const byProfile = new Map(attempts.filter((a) => a.testId === test.id).map((a) => [a.profileId, a]));
  return members.flatMap((m): Sitting[] => {
    const attempt = byProfile.get(m.profileId);
    if (!attempt && m.joinedAt > test.closesAt) return [];
    const over = attempt && finished(attempt, test, now);
    const who = { memberId: m.id, name: m.name };
    if (over) {
      const { marks, answers, startedAt, submittedAt, resumedAt, satMs, extraMinutes } = over;
      return [{ ...who, attempt: { marks: marks!, answers, startedAt, submittedAt: submittedAt!, resumedAt, satMs, extraMinutes } }];
    }
    // No mark yet, but not absent either: a teacher gave them time that has not run out.
    const until = attempt ? attemptEnd(attempt, test) : closesFor(test, m.profileId);
    return [attempt || until > now ? { ...who, until: new Date(until).toISOString() } : who];
  });
}

export const topicName = (subtopicId: string) => getSubtopic(subtopicId)?.subtopic.name ?? "a topic no longer in the course";

function analysisOf(test: ClassTest, questions: Question[], members: ClassMember[], attempts: TestAttempt[], now: number): TestAnalysis {
  return analyseTest(
    sittingsOf(test, members, attempts, now),
    questions.map((q, i) => ({ id: q.id, number: i + 1, subtopicId: q.subtopicId, misconceptions: q.optionMisconceptions })),
    topicName,
  );
}

export async function testResults(test: ClassTest, now = Date.now()): Promise<{ questions: Question[]; analysis: TestAnalysis }> {
  const questions = questionsFor(test.questionIds);
  const [members, attempts] = await Promise.all([classRepo().membersOf([test.classId]), classRepo().attemptsFor([test.id])]);
  return { questions, analysis: analysisOf(test, questions, members, attempts, now) };
}

/** The misconception's name as teachers read it. */
export const misconceptionName = (id: string | undefined) => (id ? (getMisconception(id)?.name ?? null) : null);

export interface LiveRow {
  memberId: string;
  name: string;
  state: "not-started" | "working" | "handed-in";
  /** Time ran out before they handed it in, so they can be let back in. */
  ranOut?: true;
  /** When a working student's time ends; for one who has not started, when the test closes for them if later than for the class. */
  until?: string;
  /** Minutes added to their attempt, in all. */
  extra?: number;
  /** Minutes given to them alone. */
  given?: number;
  /** They have opened Mindspark since the answers came out. */
  maySeeAnswers?: true;
}

/** Who is where, while a test is open or before giving someone more time. Progress only: no marks and no answers. */
export async function testProgress(test: ClassTest, now = Date.now()): Promise<LiveRow[]> {
  const [members, attempts] = await Promise.all([classRepo().membersOf([test.classId]), classRepo().attemptsFor([test.id])]);
  const byProfile = new Map(attempts.map((a) => [a.profileId, a]));
  return members
    .filter((m) => m.joinedAt <= test.closesAt || byProfile.has(m.profileId))
    .map((m): LiveRow => {
      const attempt = byProfile.get(m.profileId);
      const status = attemptStatus(attempt, test, now);
      const own = test.extra?.people[m.profileId];
      const until = status === "working" ? attemptEnd(attempt!, test) : status === "not-started" && own ? closesFor(test, m.profileId) : null;
      return {
        memberId: m.id,
        name: m.name,
        state: status === "cut-off" ? "handed-in" : status,
        ...(status === "cut-off" ? { ranOut: true } : {}),
        ...(until ? { until: new Date(until).toISOString() } : {}),
        ...(attempt?.extraMinutes ? { extra: attempt.extraMinutes } : {}),
        ...(own ? { given: own.minutes } : {}),
        ...(attempt?.countedAt ? { maySeeAnswers: true } : {}),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
}

/** The class across every closed test someone took. */
export async function classOverview(room: ClassRoom, now = Date.now()): Promise<ClassOverview> {
  const repo = classRepo();
  const [members, tests] = await Promise.all([repo.membersOf([room.id]), repo.testsOf([room.id])]);
  const closed = tests.filter((t) => testState(t, now) === "closed");
  const attempts = await repo.attemptsFor(closed.map((t) => t.id));
  const analysed = closed.map((t) => ({ id: t.id, title: t.title, closesAt: t.closesAt, analysis: analysisOf(t, questionsFor(t.questionIds), members, attempts, now) }));
  return overviewOf(
    analysed.filter((t) => t.analysis.students.length > 0),
    members.map((m) => ({ id: m.id, name: m.name, joinedAt: m.joinedAt })),
  );
}
