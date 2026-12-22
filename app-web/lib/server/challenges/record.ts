import "server-only";
import type { Challenge } from "@/lib/content/challenge-schema";
import { conceptResults } from "@/lib/domain/challenges/scoring";
import { challengeStateOf, finishChallenge } from "@/lib/domain/challenges/state";
import type { ActiveChallenge, ChallengeAttempt } from "@/lib/domain/challenges/types";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import type { StudentProfile } from "@/lib/domain/student/types";
import { applyCourseEvidence } from "@/lib/server/exams/record";

/** A challenge is substantial applied work: each concept counts as a difficulty-3 answer, like a lab. */
const CHALLENGE_DIFFICULTY = 3;

/**
 * A finished challenge: kept on the profile, and, on the first finish only, counted for course mastery through the
 * same path UTME, SSCE and labs take, once per concept (right when that concept's stages earned 60%). One `answer`
 * event per concept (source `challenge`, the challenge id in place of a question id) goes into `into`.
 *
 * XP follows the challenge's own rules (`challengeXp`), not the mastery engine's per-answer XP: the student sees
 * exactly the breakdown on the summary, and a replay adds only its improvement.
 */
export function applyChallengeResult(profile: StudentProfile, challenge: Challenge, active: ActiveChallenge, attempt: ChallengeAttempt, today: string, into: EvidenceEvent[]): StudentProfile {
  let next = profile;
  if (attempt.countedForMastery) {
    for (const concept of conceptResults(challenge, active)) {
      next = applyCourseEvidence(next, { id: challenge.id, subtopicId: concept.subtopicId, difficulty: CHALLENGE_DIFFICULTY }, concept.correct, today, { src: "challenge", into });
    }
  }
  return { ...next, xp: profile.xp + attempt.xp.awarded, challenges: finishChallenge(challengeStateOf(next), attempt) };
}
