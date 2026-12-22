import "server-only";
import { getMisconception, getSubtopic } from "@/lib/content/loader";
import type { Question } from "@/lib/content/schema";
import { analyseTest, type Sitting, type TestAnalysis } from "@/lib/domain/classes/analysis";
import { overviewOf, type ClassOverview } from "@/lib/domain/classes/overview";
import { attemptEnd, testState } from "@/lib/domain/classes/schedule";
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
    return [{ memberId: m.id, name: m.name, attempt: over ? { marks: over.marks!, answers: over.answers, startedAt: over.startedAt, submittedAt: over.submittedAt! } : undefined }];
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
}

/** Who is where while a test is open. Progress only: no marks and no answers until it closes. */
export async function testProgress(test: ClassTest, now = Date.now()): Promise<LiveRow[]> {
  const [members, attempts] = await Promise.all([classRepo().membersOf([test.classId]), classRepo().attemptsFor([test.id])]);
  const byProfile = new Map(attempts.map((a) => [a.profileId, a]));
  return members
    .map((m): LiveRow => {
      const attempt = byProfile.get(m.profileId);
      return { memberId: m.id, name: m.name, state: !attempt ? "not-started" : attempt.submittedAt || now >= attemptEnd(attempt, test) ? "handed-in" : "working" };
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
