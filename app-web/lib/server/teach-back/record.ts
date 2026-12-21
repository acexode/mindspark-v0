import "server-only";
import { localDate } from "@/lib/domain/student/activity";
import { coverage, missingIds, recordAttempt } from "@/lib/domain/teach-back/result";
import type { TeachBackAttempt, TeachBackSpec } from "@/lib/domain/teach-back/types";
import { toView, type TeachBackView } from "@/lib/domain/teach-back/view";
import { logEvidence } from "@/lib/server/evidence/store";
import { currentSessionId, updateProfile } from "@/lib/server/profile/store";
import { saveAttempt } from "./attempts";

/**
 * Writes one marked attempt: the best score and badge on the profile, one event in the evidence log, and the
 * answer itself in the attempt store. Mastery is not touched: teach-back is evidence, not a score (plan 3.3).
 */
export async function recordTeachBack(spec: Pick<TeachBackSpec, "subtopicId" | "points">, attempt: TeachBackAttempt, now = new Date()): Promise<TeachBackView> {
  let outcome: ReturnType<typeof recordAttempt> | null = null;
  await updateProfile((profile) => {
    outcome = recordAttempt(profile.teachBack, spec.subtopicId, attempt.marking, localDate(now));
    return { ...profile, teachBack: outcome.state };
  });
  const done = outcome as ReturnType<typeof recordAttempt> | null;
  const profileId = await currentSessionId();
  await logEvidence(profileId, [
    { k: "teachback", at: now.toISOString(), sub: spec.subtopicId, score: coverage(attempt.marking.points), missing: missingIds(attempt.marking.points) },
  ]);
  if (profileId) await saveAttempt(profileId, attempt);
  return toView(spec, attempt, done?.record, done?.newBadge ?? false);
}
