import { z } from "zod";
import type { MasteryMap } from "@/lib/domain/mastery/mastery";
import { MAX_QUESTIONS } from "./check";
import type { PlacementState, SubjectPlacement } from "./types";

/** The classes whose topics start with work from earlier years. JSS1 starts at the beginning, which is right. */
export const PLACEMENT_CLASSES: readonly string[] = ["JSS2", "JSS3"];

/** Up to this many subtopics practised still counts as new to the subject. */
const LITTLE_PROGRESS = 2;

const id = z.string().min(1).max(200);
const at = z.string().min(10).max(40);
const classLevel = z.string().min(1).max(20);
const answers = z.array(z.object({ q: id, sub: id, outcome: z.enum(["right", "wrong", "not-learnt"]) })).max(MAX_QUESTIONS);
const subjectSchema = z.object({
  sitting: z.object({ seed: z.string().min(1).max(80), classLevel, startedAt: at, answers }).optional(),
  result: z.object({ at, classLevel, answers, pastSubtopicIds: z.array(id).max(500), openTopicIds: z.array(id).max(100) }).optional(),
  declined: z.object({ classLevel, at }).optional(),
});

/** The stored state, checked subject by subject: one that does not parse (a file made by hand) is dropped, not trusted. */
export function readPlacement(value: unknown): PlacementState {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const state: PlacementState = {};
  for (const [subjectId, entry] of Object.entries(value).slice(0, 50)) {
    const parsed = subjectSchema.safeParse(entry);
    if (parsed.success) state[subjectId] = parsed.data;
  }
  return state;
}

/** Subtopics before the student's starting points, in every subject. */
export function pastIds(state: PlacementState | undefined): Set<string> {
  return new Set(Object.values(state ?? {}).flatMap((s) => s.result?.pastSubtopicIds ?? []));
}

/**
 * Subtopics to show and treat as "Placed past": before a starting point and never practised. Once there is a real
 * answer the student's own record speaks for the subtopic, for better or worse.
 */
export function placedPastIds(state: PlacementState | undefined, mastery: MasteryMap): Set<string> {
  return new Set([...pastIds(state)].filter((sub) => (mastery[sub]?.evidenceCount ?? 0) === 0));
}

/** The check under way in this class, if any. One left from another class is out of date and ignored. */
export function sittingFor(entry: SubjectPlacement | undefined, classLevelNow: string) {
  return entry?.sitting?.classLevel === classLevelNow ? entry.sitting : undefined;
}

export type PlacementOffer = "offer" | "resume" | null;

/**
 * Whether to put the check in front of the student. Once per class: a finished or declined check is not brought up again
 * until they move class, and someone already well into the subject is left alone. They can always open it themselves.
 */
export function offerFor(entry: SubjectPlacement | undefined, input: { classLevel: string; practisedSubtopics: number; clearedTopics: number }): PlacementOffer {
  if (!PLACEMENT_CLASSES.includes(input.classLevel)) return null;
  if (sittingFor(entry, input.classLevel)) return "resume";
  if (entry?.result?.classLevel === input.classLevel || entry?.declined?.classLevel === input.classLevel) return null;
  return input.practisedSubtopics <= LITTLE_PROGRESS && input.clearedTopics === 0 ? "offer" : null;
}
