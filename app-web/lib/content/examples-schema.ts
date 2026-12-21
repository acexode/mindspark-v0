import { z } from "zod";
import { ID_PATTERNS, misconceptionIdSchema } from "./schema";

/**
 * Worked examples: a problem solved one step at a time, each step with the reason for it. One file per subtopic,
 * beside its lesson: `topics/<topic>/<subtopic>.examples.json`. Id grammar: `{subtopicId}.we{NN}`, for example
 * `sec.mathematics.algebra.linear-equations.we01`. Contract: docs/content-authoring-guide.md §8e.
 *
 * On one or two steps the student first predicts the next line from four options. `correctOptionId` and
 * `optionMisconceptions` are answer-key fields: `toPublicExample()` strips them, and also hides the predicted
 * step's own line (it is the correct option, word for word) until the server has checked the pick.
 */

const SLUG = "[a-z0-9]+(?:-[a-z0-9]+)*";
export const WORKED_EXAMPLE_ID_PATTERN = new RegExp(`^(sec|ug)\\.${SLUG}\\.${SLUG}\\.${SLUG}\\.we\\d{2}$`);
export const PREDICT_OPTION_IDS = ["a", "b", "c", "d"] as const;

/** LaTeX shown in display maths: no `$` delimiters. */
const latex = z.string().trim().min(1).refine((text) => !text.includes("$"), "LaTeX only, without $ delimiters");
const prose = z.string().trim().min(2);

const predictSchema = z.object({
  prompt: z.string().trim().min(5).max(200),
  options: z
    .array(z.object({ id: z.enum(PREDICT_OPTION_IDS), math: latex }))
    .length(4)
    .refine((options) => options.map((o) => o.id).join("") === "abcd", "Options must be a, b, c and d, in order"),
  correctOptionId: z.enum(PREDICT_OPTION_IDS),
  optionMisconceptions: z.record(z.string().regex(/^[a-d]$/, "Option ids are a to d"), misconceptionIdSchema).optional(),
});

const stepSchema = z.object({
  math: latex,
  /** The reason for the step, in one or two plain sentences. */
  why: prose.max(400),
  predict: predictSchema.optional(),
});

export const MIN_STEPS = 3;
export const MAX_STEPS = 8;
export const MAX_PREDICTS = 2;

/** Lines compare without their spaces: `3x = 12` and `3x=12` are the same line. */
export function sameLine(a: string, b: string): boolean {
  return a.replace(/\s+/g, "") === b.replace(/\s+/g, "");
}

export const workedExampleSchema = z
  .object({
    id: z.string().regex(WORKED_EXAMPLE_ID_PATTERN, "Invalid worked example id"),
    title: prose.max(80),
    difficulty: z.enum(["core", "stretch"]),
    problem: prose.max(600),
    steps: z.array(stepSchema).min(MIN_STEPS).max(MAX_STEPS),
    answer: latex,
    /** How to check the answer: substitute it back, or test it another way. */
    check: prose.max(500),
    misconceptionIds: z.array(misconceptionIdSchema).default([]),
  })
  .superRefine((example, ctx) => {
    const issue = (message: string, path: (string | number)[]) => ctx.addIssue({ code: z.ZodIssueCode.custom, message, path });
    let predicts = 0;
    example.steps.forEach((step, index) => {
      const predict = step.predict;
      if (!predict) return;
      predicts += 1;
      const at = ["steps", index, "predict"];
      if (index === 0) issue("The first step cannot be a predict step: there is nothing before it to go on", at);
      const right = predict.options.find((o) => o.id === predict.correctOptionId);
      if (!right || !sameLine(right.math, step.math)) issue("The correct option must equal the step's math", [...at, "correctOptionId"]);
      const lines = new Set(predict.options.map((o) => o.math.replace(/\s+/g, "")));
      if (lines.size !== predict.options.length) issue("Two options read the same", [...at, "options"]);
      if (predict.optionMisconceptions?.[predict.correctOptionId]) issue("The correct option cannot carry a misconception", [...at, "optionMisconceptions"]);
    });
    if (predicts < 1 || predicts > MAX_PREDICTS) issue(`Needs 1 or ${MAX_PREDICTS} predict steps, has ${predicts}`, ["steps"]);
    const last = example.steps.at(-1);
    if (last && !sameLine(last.math, example.answer)) issue("answer must equal the last step's math", ["answer"]);
  });

export const workedExampleFileSchema = z
  .object({
    subtopicId: z.string().regex(ID_PATTERNS.subtopic, "Invalid subtopic id"),
    examples: z.array(workedExampleSchema).min(2).max(6),
  })
  .superRefine((file, ctx) => {
    const seen = new Set<string>();
    file.examples.forEach((example, index) => {
      if (!example.id.startsWith(`${file.subtopicId}.we`)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Example id must be ${file.subtopicId}.weNN`, path: ["examples", index, "id"] });
      }
      if (seen.has(example.id)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Duplicate example id", path: ["examples", index, "id"] });
      seen.add(example.id);
    });
    if (!file.examples.some((e) => e.difficulty === "core")) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "At least one example must be core", path: ["examples"] });
    }
  });

export type WorkedExample = z.infer<typeof workedExampleSchema>;
export type WorkedExampleStep = z.infer<typeof stepSchema>;
export type WorkedExampleFile = z.infer<typeof workedExampleFileSchema>;
export type PredictOptionId = (typeof PREDICT_OPTION_IDS)[number];

/* ------------------------------------------------------------ public shape */

/**
 * A step as the browser sees it. A predict step carries only its prompt and options: its line, its reason and
 * which option is right arrive from the server once the student has picked.
 */
export type PublicStep =
  | { kind: "shown"; math: string; why: string }
  | { kind: "predict"; prompt: string; options: Array<{ id: PredictOptionId; math: string }> };

/** A worked example with the answer key stripped: no correct option, no misconception map, no answer or check. */
export interface PublicWorkedExample {
  id: string;
  subtopicId: string;
  title: string;
  difficulty: WorkedExample["difficulty"];
  problem: string;
  steps: PublicStep[];
}

export function subtopicOfExample(exampleId: string): string {
  return exampleId.replace(/\.we\d{2}$/, "");
}

export function toPublicExample(example: WorkedExample): PublicWorkedExample {
  return {
    id: example.id,
    subtopicId: subtopicOfExample(example.id),
    title: example.title,
    difficulty: example.difficulty,
    problem: example.problem,
    steps: example.steps.map((step): PublicStep =>
      step.predict
        ? { kind: "predict", prompt: step.predict.prompt, options: step.predict.options.map(({ id, math }) => ({ id, math })) }
        : { kind: "shown", math: step.math, why: step.why },
    ),
  };
}
