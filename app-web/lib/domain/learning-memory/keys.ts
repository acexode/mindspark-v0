import type { HelpStrategy } from "./types";

/**
 * Stable keys for derived facts. A removed fact's key goes into `hidden`, and a fact whose key is hidden is never
 * derived again, so each key names the fact itself, not the evidence behind it: a struggle with a subtopic stays
 * removed however many more wrong answers follow.
 */
export const factKey = {
  onboardingGoal: () => "goal:onboarding",
  struggle: (subtopicId: string) => `struggle:${subtopicId}`,
  misconception: (id: string) => `misconception:${id}`,
  helped: (subtopicId: string, strategy: HelpStrategy) => `helped:${subtopicId}:${strategy}`,
  explain: (subtopicId: string) => `explain:${subtopicId}`,
  /** One session, not the subtopic: removing last time's note must not hide the next session's. */
  lastSession: (subtopicId: string, on: string) => `last:${subtopicId}:${on}`,
} as const;

/** What a hidden key may look like: the prefixes above, ids and dates only. Anything else is refused. */
export const FACT_KEY_PATTERN = /^(goal:onboarding|struggle:[\w.-]{1,200}|misconception:[\w.-]{1,200}|helped:[\w.-]{1,200}:[a-z-]{1,20}|explain:[\w.-]{1,200}|last:[\w.-]{1,200}:\d{4}-\d{2}-\d{2})$/;

/** Removed facts kept at most; the oldest are dropped first. Plenty for years of use, and bounded. */
export const MAX_HIDDEN = 300;
