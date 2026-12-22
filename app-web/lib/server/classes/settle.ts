import "server-only";
import { getQuestionById } from "@/lib/content/loader";
import { attemptEnd, resultsAt, testState } from "@/lib/domain/classes/schedule";
import { markPaper } from "@/lib/domain/classes/paper";
import type { ClassTest, TestAttempt } from "@/lib/domain/classes/types";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { localDate } from "@/lib/domain/student/activity";
import { logEvidence } from "@/lib/server/evidence/store";
import { applyCourseEvidence } from "@/lib/server/exams/record";
import { recordMisconceptions } from "@/lib/server/misconceptions/record";
import { updateProfileById } from "@/lib/server/profile/store";
import { answerKey } from "./bank";
import { classRepo } from "./store";

/** An attempt with its marks, once it is over: handed in, or out of time (the last autosave is what counts). */
export function finished(attempt: TestAttempt, test: ClassTest, now: number): TestAttempt | null {
  if (attempt.submittedAt && attempt.marks) return attempt;
  const end = attemptEnd(attempt, test);
  if (now < end) return null;
  return { ...attempt, submittedAt: new Date(end).toISOString(), marks: markPaper(attempt, answerKey(attempt.paper.map((p) => p.questionId))) };
}

/**
 * Puts one finished attempt into the student's own practice record, once ever. Never before the test has closed: a rise
 * in mastery, XP or a new line in the mistakes notebook would tell a student which answers were right while others are
 * still sitting it. `countedAt` is set under the attempt's lock, so two tabs cannot count it twice. Blanks are not
 * evidence of anything and are left out.
 */
async function countAttempt(test: ClassTest, profileId: string, now: number): Promise<void> {
  const due = await classRepo().changeAttempt<TestAttempt | null>(test.id, profileId, (current) => {
    const over = current && !current.countedAt ? finished(current, test, now) : null;
    return over ? { result: over, write: { ...over, countedAt: new Date(now).toISOString() } } : { result: null };
  });
  if (!due) return;
  const at = new Date(due.submittedAt!);
  const day = localDate(at);
  const events: EvidenceEvent[] = [];
  const saved = await updateProfileById(profileId, (current) => {
    events.length = 0;
    let profile = current;
    for (const { questionId } of due.paper) {
      const question = getQuestionById(questionId);
      const opt = due.answers[questionId];
      if (!question || !opt || due.marks?.[questionId] === undefined) continue;
      profile = applyCourseEvidence(profile, question, due.marks[questionId], day, { src: "class-test", opt, at, into: events });
    }
    // The work belongs to the day it was done, but a later day the student has been active on is not undone.
    const lastActiveDate = current.lastActiveDate && current.lastActiveDate > day ? current.lastActiveDate : profile.lastActiveDate;
    return { ...profile, lastActiveDate };
  });
  if (!saved) return;
  await logEvidence(profileId, events);
  await recordMisconceptions(profileId, events, (updater) => updateProfileById(profileId, updater));
}

/** Called by the pages a student meets after a test (Home, Classes), before their profile is read. Cheap when nothing is due. */
export async function countClosedTests(profileId: string, now = Date.now()): Promise<void> {
  const waiting = (await classRepo().attemptsBy(profileId)).filter((a) => !a.countedAt);
  for (const attempt of waiting) {
    const test = await classRepo().getTest(attempt.testId);
    if (test && testState(test, now) === "closed") await countAttempt(test, profileId, now);
  }
}

/**
 * Before a test is deleted, everyone's answers in it go into their own practice: deleting a class takes the class's
 * results, not what students have learnt. One still running is closed first; nobody can go on with a test that is gone.
 */
export async function countBeforeDeleting(tests: ClassTest[], now = Date.now()): Promise<void> {
  for (const test of tests) {
    if (test.status === "draft") continue;
    const ended = resultsAt(test) <= now ? test : { ...test, closesAt: new Date(Math.min(now, Date.parse(test.closesAt))).toISOString() };
    for (const attempt of await classRepo().attemptsFor([test.id])) if (!attempt.countedAt) await countAttempt(ended, attempt.profileId, now);
  }
}
