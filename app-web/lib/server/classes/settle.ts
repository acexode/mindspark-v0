import "server-only";
import { getQuestionById } from "@/lib/content/loader";
import { endedNow } from "@/lib/domain/classes/extra-time";
import { attemptEnd, GRACE_MS, testState } from "@/lib/domain/classes/schedule";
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

/** An attempt with its marks, once it is over: handed in, or out of time and past the last save (which is what counts). */
export function finished(attempt: TestAttempt, test: ClassTest, now: number, grace = GRACE_MS): TestAttempt | null {
  if (attempt.submittedAt && attempt.marks) return attempt;
  const end = attemptEnd(attempt, test);
  if (now < end + grace) return null;
  return { ...attempt, endedBy: "time", submittedAt: new Date(end).toISOString(), marks: markPaper(attempt, answerKey(attempt.paper.map((p) => p.questionId))) };
}

/**
 * Puts one finished attempt into the student's own practice record, once ever. Never before the test has closed: a rise
 * in mastery, XP or a new line in the mistakes notebook would tell a student which answers were right while others are
 * still sitting it. `countedAt` is set under the attempt's lock, so two tabs cannot count it twice. Blanks are not
 * evidence of anything and are left out. If a teacher reopens an attempt that was counted, only questions it had not
 * answered then are counted when it ends again. `stop` ends one that is still running, before its test is deleted.
 */
async function countAttempt(testId: string, profileId: string, now: number, stop = false): Promise<void> {
  const due = await classRepo().changeAttempt<TestAttempt | null>(testId, profileId, (current, test) => {
    if (!current || !test || current.countedAt || (!stop && testState(test, now) !== "closed")) return { result: null };
    const over = stop ? finished(current, endedNow(test, now), now, 0) : finished(current, test, now);
    return over ? { result: over, write: { ...over, countedAt: new Date(now).toISOString() } } : { result: null };
  });
  if (!due) return;
  const at = new Date(due.submittedAt!);
  const day = localDate(at);
  const events: EvidenceEvent[] = [];
  const saved = await updateProfileById(profileId, (current) => {
    events.length = 0;
    let profile = current;
    const before = new Set(due.counted);
    for (const { questionId } of due.paper) {
      const question = getQuestionById(questionId);
      const opt = due.answers[questionId];
      if (!question || !opt || before.has(questionId) || due.marks?.[questionId] === undefined) continue;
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
    if (test && testState(test, now) === "closed") await countAttempt(test.id, profileId, now);
  }
}

/**
 * Before a test is deleted, everyone's answers in it go into their own practice: deleting a class takes the class's
 * results, not what students have learnt. One still running is closed first; nobody can go on with a test that is gone.
 */
export async function countBeforeDeleting(tests: ClassTest[], now = Date.now()): Promise<void> {
  for (const test of tests) {
    if (test.status === "draft") continue;
    for (const attempt of await classRepo().attemptsFor([test.id])) if (!attempt.countedAt) await countAttempt(test.id, attempt.profileId, now, true);
  }
}
