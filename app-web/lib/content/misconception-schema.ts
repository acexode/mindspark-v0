import { z } from "zod";
import { ID_PATTERNS, misconceptionIdSchema } from "./schema";

/**
 * Misconception catalogue: one file per subject, `content/subjects/<subject>/misconceptions.json`.
 * Id grammar: `{level}.{subject}.mc.{slug}`, e.g. `sec.mathematics.mc.square-of-sum-as-sum-of-squares`.
 *
 * Questions point wrong options at these ids through `optionMisconceptions`
 * (an answer-key field, stripped by `toPublicQuestion()`).
 *
 * Remedies point at whole lessons: lesson blocks have no stable ids (they are
 * an ordered array, and an index would silently move when a block is added),
 * so a block-level reference would not survive editing.
 */

const subtopicId = z.string().regex(ID_PATTERNS.subtopic, "Invalid subtopic id");
const lessonId = z.string().regex(ID_PATTERNS.lesson, "Invalid lesson id");
const questionId = z.string().regex(ID_PATTERNS.question, "Invalid question id");

export const misconceptionSchema = z.object({
  id: misconceptionIdSchema,
  /** Short title for teachers and reports. */
  name: z.string().min(5).max(80),
  /** What the student does, for teachers. */
  description: z.string().min(20).max(400),
  /** One kind, second-person sentence shown to the student. */
  studentWording: z.string().min(20).max(240),
  subtopicIds: z.array(subtopicId).min(1),
  remedy: z.object({
    /** Lessons to revisit, by lesson id (`{subtopicId}.lesson`). */
    lessonIds: z.array(lessonId).default([]),
    /** Bank questions whose wrong options map to this misconception; up to three are used to check it. */
    probeQuestionIds: z.array(questionId).default([]),
  }),
});

export const misconceptionFileSchema = z
  .object({
    subjectId: z.string().regex(ID_PATTERNS.subject, "Invalid subject id"),
    misconceptions: z.array(misconceptionSchema).min(1),
  })
  .superRefine((file, ctx) => {
    file.misconceptions.forEach((m, i) => {
      if (!m.id.startsWith(`${file.subjectId}.mc.`)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Misconception id must be namespaced under ${file.subjectId}.mc`,
          path: ["misconceptions", i, "id"],
        });
      }
    });
  });

export type Misconception = z.infer<typeof misconceptionSchema>;
export type MisconceptionFile = z.infer<typeof misconceptionFileSchema>;
