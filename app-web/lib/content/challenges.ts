import type { Challenge, ChallengeLevel } from "./challenge-schema";
import { getContentIndex, idSlug } from "./loader";

export function getChallenge(id: string): Challenge | null {
  // Optional chaining: test doubles of the content index often leave the challenge map out.
  return getContentIndex().challengeById?.get(id) ?? null;
}

export function getChallengesForLevel(level: ChallengeLevel): Challenge[] {
  return [...(getContentIndex().challengeById?.values() ?? [])].filter((c) => c.level === level);
}

/** The challenge at `/challenges/<slug>`. Slugs are unique across levels (`content:validate` checks). */
export function resolveChallenge(slug: string): Challenge | null {
  for (const challenge of getContentIndex().challengeById?.values() ?? []) {
    if (idSlug(challenge.id) === slug) return challenge;
  }
  return null;
}

export function challengeHref(challenge: Pick<Challenge, "id">): string {
  return `/challenges/${idSlug(challenge.id)}`;
}

/** The subjects a challenge mixes, from its stages' subtopic ids, in the order they first appear. */
export function challengeSubjectIds(challenge: Pick<Challenge, "stages">): string[] {
  return [...new Set(challenge.stages.flatMap((s) => s.conceptIds.map((id) => id.split(".").slice(0, 2).join("."))))];
}
