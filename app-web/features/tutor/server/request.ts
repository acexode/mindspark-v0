import { z } from "zod";
import { MAX_SELECTION_CHARS } from "@/lib/domain/skills/selection";

export const MAX_MESSAGE_CHARS = 1000;
export const MAX_HISTORY_TURNS = 6;

const id = z.string().min(1).max(200);

/** Everything the client may send. Learning outcomes and answer keys are never accepted here. */
export const tutorRequestSchema = z.object({
  subjectName: z.string().max(200).optional(),
  subtopicId: id.optional(),
  topicId: id.optional(),
  userMessage: z.string().trim().max(MAX_MESSAGE_CHARS).optional(),
  alternateExplanation: z.boolean().optional(),
  surface: z.enum(["general", "lesson", "practice", "quiz-review"]).optional(),
  mode: z.enum(["explain", "hint", "check-my-thinking"]).optional(),
  questionId: id.optional(),
  /** A misconception the student is working on (the fix-it pathway). The server looks up its words and checks the student has it. */
  misconceptionId: z.string().regex(/^(sec|ug)\.[a-z0-9-]+\.mc\.[a-z0-9-]+$/).max(200).optional(),
  studentAnswer: z
    .object({
      optionId: id.optional(),
      optionIds: z.array(id).max(20).optional(),
      value: z.string().max(200).optional(),
    })
    .optional(),
  /** A dialogue skill's id; the server looks up its rules, so no prompt text is ever accepted. */
  skill: z.string().regex(/^[a-z0-9-]+$/).max(40).optional(),
  skillTurn: z.number().int().min(0).max(50).optional(),
  /** Text the student highlighted in the lesson, and the indexes of the blocks it spans. */
  selection: z
    .object({
      text: z.string().trim().min(1).max(MAX_SELECTION_CHARS),
      blocks: z.array(z.number().int().min(0).max(1000)).max(40),
    })
    .optional(),
  history: z
    .array(z.object({ role: z.enum(["student", "tutor"]), text: z.string().max(4000) }))
    .max(MAX_HISTORY_TURNS)
    .optional(),
});

export type TutorRequest = z.infer<typeof tutorRequestSchema>;
