import type { Challenge } from "@/lib/content/challenge-schema";
import type { ChallengeState } from "./types";

type Linked = Pick<Challenge, "id" | "stages" | "classLevel" | "minutes">;

/** Whether any stage uses a subtopic under this subject or topic. */
export function usesUnder(challenge: Pick<Challenge, "stages">, id: string): boolean {
  return challenge.stages.some((s) => s.conceptIds.some((c) => c.startsWith(`${id}.`)));
}

/**
 * The challenges that use a subject or topic and suit this class or a younger one, the nearest to the class first,
 * then the shorter. `classes` lists the level's classes, youngest first.
 */
export function challengesUnder<C extends Linked>(challenges: readonly C[], id: string, classLevel: string, classes: readonly string[]): C[] {
  const mine = classes.indexOf(classLevel);
  return challenges
    .filter((c) => usesUnder(c, id) && classes.indexOf(c.classLevel) <= mine)
    .sort((a, b) => classes.indexOf(b.classLevel) - classes.indexOf(a.classLevel) || a.minutes - b.minutes);
}

/** The challenge to offer now that a topic is mastered: one never opened, and only the first time it is asked. */
export function challengeToOffer<C extends Linked>(under: readonly C[], topicId: string, state: ChallengeState): C | null {
  if (state.offered?.includes(topicId)) return null;
  return under.find((c) => !state.active[c.id] && !state.attempts.some((a) => a.challengeId === c.id)) ?? null;
}

export function withOffered(state: ChallengeState, topicId: string): ChallengeState {
  return state.offered?.includes(topicId) ? state : { ...state, offered: [...(state.offered ?? []), topicId] };
}
