import "server-only";
import { attemptStatus } from "@/lib/domain/classes/extra-time";
import type { StudentProfile } from "@/lib/domain/student/types";
import { currentProfileId } from "@/lib/server/auth";
import { classRepo } from "./store";

/**
 * The signed-in student's profile with the questions of a reopened class test left out of their mistakes notebook until
 * that test ends. Its answers were counted before the teacher gave them more time, so the notebook would otherwise list
 * exactly the ones they got wrong. For showing only: never write the result back.
 */
export async function withoutRunningTest(profile: StudentProfile, now = Date.now()): Promise<StudentProfile> {
  if (!profile.mistakes?.items.length) return profile;
  const id = await currentProfileId();
  const reopened = id ? (await classRepo().attemptsBy(id)).filter((a) => a.counted?.length && !a.submittedAt) : [];
  const held = new Set<string>();
  for (const attempt of reopened) {
    const test = await classRepo().getTest(attempt.testId);
    if (test && attemptStatus(attempt, test, now) === "working") for (const { questionId } of attempt.paper) held.add(questionId);
  }
  if (held.size === 0) return profile;
  return { ...profile, mistakes: { ...profile.mistakes, items: profile.mistakes.items.filter((m) => !held.has(m.questionId)) } };
}
