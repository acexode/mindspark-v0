import { z } from "zod";
import { FACT_KEY_PATTERN, MAX_HIDDEN, factKey } from "./keys";
import { EMPTY_STORED_MEMORY, EXPLANATION_STYLES, PACES, type MemoryGoal, type StoredMemory } from "./types";

/** Goals the student may keep, onboarding's included. */
export const MAX_GOALS = 5;
export const GOAL_MAX_CHARS = 120;

/**
 * A goal is about learning. Contact details have no place in it: a child might type a phone number or an email
 * address into any box, so those are refused with a plain reason rather than stored.
 */
export const goalTextSchema = z
  .string()
  .transform((s) => s.replace(/\s+/g, " ").trim())
  .pipe(
    z
      .string()
      .min(3, "Write a few words about what you want to achieve.")
      .max(GOAL_MAX_CHARS, `Keep it under ${GOAL_MAX_CHARS} characters.`)
      .refine((s) => !/[^\s@]+@[^\s@]+\.[^\s@]+/.test(s), "Leave out email addresses: a goal is about your learning.")
      .refine((s) => !/(\d[\s-]?){7,}/.test(s), "Leave out phone numbers: a goal is about your learning.")
      .refine((s) => !/(https?:\/\/|www\.)/i.test(s), "Leave out links: a goal is about your learning."),
  );

const goalId = z.string().regex(/^(onboarding|g[a-z0-9]{4,20})$/);

export const addGoalInput = z.object({ text: goalTextSchema });
export const editGoalInput = z.object({ id: goalId, text: goalTextSchema });
export const removeGoalInput = z.object({ id: goalId });
export const preferencesInput = z
  .object({
    explanationStyle: z.enum(EXPLANATION_STYLES).nullable(),
    pace: z.enum(PACES).nullable(),
  })
  .strict();
export const hideFactInput = z.object({ key: z.string().regex(FACT_KEY_PATTERN) });

const stored = (memory: StoredMemory | undefined): StoredMemory => memory ?? EMPTY_STORED_MEMORY;
const onboardingShown = (memory: StoredMemory) => !memory.hidden.includes(factKey.onboardingGoal());

/** How many goals the student has, onboarding's counted while it is shown. */
export function goalCount(memory: StoredMemory | undefined): number {
  const m = stored(memory);
  return m.goals.length + (onboardingShown(m) ? 1 : 0);
}

export function addGoal(memory: StoredMemory | undefined, goal: MemoryGoal): StoredMemory | null {
  const m = stored(memory);
  if (goalCount(m) >= MAX_GOALS) return null;
  return { ...m, goals: [...m.goals, goal] };
}

/** Editing onboarding's goal turns it into the student's own: it is hidden and their words take its place first. */
export function editGoal(memory: StoredMemory | undefined, id: string, text: string, today: string, newId: string): StoredMemory | null {
  const m = stored(memory);
  if (id === "onboarding") {
    if (!onboardingShown(m)) return null;
    return { ...hideFact(m, factKey.onboardingGoal()), goals: [{ id: newId, text, setOn: today }, ...m.goals] };
  }
  if (!m.goals.some((g) => g.id === id)) return null;
  return { ...m, goals: m.goals.map((g) => (g.id === id ? { ...g, text, setOn: today } : g)) };
}

export function removeGoal(memory: StoredMemory | undefined, id: string): StoredMemory {
  const m = stored(memory);
  if (id === "onboarding") return hideFact(m, factKey.onboardingGoal());
  return { ...m, goals: m.goals.filter((g) => g.id !== id) };
}

export function setPreferences(memory: StoredMemory | undefined, input: z.infer<typeof preferencesInput>): StoredMemory {
  const m = stored(memory);
  return {
    ...m,
    preferences: {
      ...(input.explanationStyle ? { explanationStyle: input.explanationStyle } : {}),
      ...(input.pace ? { pace: input.pace } : {}),
    },
  };
}

/** Removes a derived fact for good. Only well-formed keys are kept, the newest last, and the list is bounded. */
export function hideFact(memory: StoredMemory | undefined, key: string): StoredMemory {
  const m = stored(memory);
  if (!FACT_KEY_PATTERN.test(key) || m.hidden.includes(key)) return m;
  return { ...m, hidden: [...m.hidden, key].slice(-MAX_HIDDEN) };
}

/**
 * "Forget everything": goals and preferences go, and nothing studied before `now` is read for memory again.
 * Marks, mastery and the evidence log itself are untouched; only what memory remembers starts afresh.
 */
export function forgetEverything(now: string): StoredMemory {
  return { goals: [], preferences: {}, hidden: [factKey.onboardingGoal()], since: now };
}
