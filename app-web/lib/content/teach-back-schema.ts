import { z } from "zod";

/**
 * Teach Me Back key points: the optional `teachBack` field on a lesson. A student explains the subtopic in their
 * own words and is told which of these points they covered. Everything here is drawn from the lesson itself, so
 * a student is never marked down for something we did not teach.
 *
 * `accept` phrases are matched generously, offline: lower case, punctuation ignored, simple word endings ignored
 * ("balances" matches "balance"), and a phrase straight after "not", "no", "never"... does not count. Any one
 * phrase covers the point, so list the different ways a student might say it, not every word of the point.
 */
const phrase = z.string().trim().min(2).max(80);

export const teachBackKeyPointSchema = z.object({
  id: z.string().regex(/^kp[1-9]$/, "Key point ids are kp1 to kp9"),
  /** The point as a student would be shown it in feedback: one plain sentence. */
  text: z.string().min(8).max(200),
  /** The follow-up question asked when this point is the biggest gap. It must not give the point away. */
  ask: z.string().min(10).max(200).regex(/\?$/, "A follow-up question ends with a question mark").optional(),
  accept: z.array(phrase).min(1).max(12),
});

export const teachBackErrorSchema = z.object({
  /** The wrong idea, stated plainly: "Plants get their food from the soil". */
  text: z.string().min(8).max(200),
  /** Phrases that signal it. Negated phrases ("not from the soil") do not count. */
  detect: z.array(phrase).min(1).max(8),
  /** The right idea, shown beside the wrong one. */
  correction: z.string().min(8).max(240),
  /** The key point the error belongs to, so feedback can sit beside it. */
  keyPoint: z.string().regex(/^kp[1-9]$/).optional(),
});

export const teachBackSchema = z
  .object({
    /** What the student is asked, in the second person: "In your own words, explain how...". */
    prompt: z.string().min(20).max(400),
    keyPoints: z.array(teachBackKeyPointSchema).min(3, "Teach-back needs 3 to 6 key points").max(6, "Teach-back needs 3 to 6 key points"),
    commonErrors: z.array(teachBackErrorSchema).max(6).default([]),
  })
  .superRefine((value, ctx) => {
    const ids = new Set<string>();
    value.keyPoints.forEach((point, i) => {
      if (ids.has(point.id)) ctx.addIssue({ code: "custom", path: ["keyPoints", i, "id"], message: `Duplicate key point id ${point.id}` });
      ids.add(point.id);
    });
    value.commonErrors.forEach((error, i) => {
      if (error.keyPoint && !ids.has(error.keyPoint)) {
        ctx.addIssue({ code: "custom", path: ["commonErrors", i, "keyPoint"], message: `Unknown key point ${error.keyPoint}` });
      }
    });
  });

export type TeachBack = z.infer<typeof teachBackSchema>;
export type TeachBackKeyPoint = z.infer<typeof teachBackKeyPointSchema>;
export type TeachBackError = z.infer<typeof teachBackErrorSchema>;
