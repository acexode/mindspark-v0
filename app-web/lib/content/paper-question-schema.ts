import { z } from "zod";
import { readMaths, readNumber } from "@/lib/domain/igcse/value";
import { difficultySchema, ID_PATTERNS, objectiveSchema, provenanceSchema } from "./schema";

/**
 * Written exam questions with parts and marks, as Cambridge IGCSE sets them: `<subtopic>.papers.json`, beside the lesson.
 * The answer to a part is kept as typed maths (`lib/domain/igcse/value.ts`), so a program can mark it; what a program
 * cannot mark (a sketch, a reason) is `written`, and the student ticks the marks against the working.
 */
const PAPER_ID = /^sec\.[a-z0-9-]+\.[a-z0-9-]+\.[a-z0-9-]+\.w\d{2}$/;

const typed = z.string().min(1).refine((text) => readMaths(text) !== null, "Not maths the reader can read: write it on one line, e.g. 3*sqrt(5)/2 or (x+3)*(x-2)");
const typedNumber = z.string().min(1).refine((text) => readNumber(text) !== null, "Must work out to a number, e.g. 12.5, 3/8, 2*sqrt(5) or 36*pi");

/** How exact the answer must be. Cambridge's rule is 3 significant figures (1 decimal place for degrees) unless the answer is exact or the question says otherwise. */
const accuracySchema = z.union([z.literal("exact"), z.literal("3sf"), z.literal("1dp"), z.object({ dp: z.number().int().min(0).max(5) }), z.object({ sf: z.number().int().min(1).max(5) })]);

const around = { before: z.string().max(20).optional(), after: z.string().max(20).optional() };

export const paperAnswerSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("number"),
    /** The exact value, not the rounded one. */
    value: typedNumber,
    accuracy: accuracySchema.default("exact"),
    /** For a value read from a drawn graph or measured: anything in between is right. */
    range: z.tuple([z.number(), z.number()]).optional(),
    /** The question asks for it written this way, so an equal value in another form loses the last mark. */
    form: z.enum(["simplest-fraction", "surd", "standard-form", "in-pi"]).optional(),
    ...around,
  }),
  /** Several numbers. With labels, one box each in that order ("x", "y"); without, any order. */
  z.object({ kind: z.literal("numbers"), values: z.array(typedNumber).min(2).max(6), labels: z.array(z.string().min(1).max(8)).optional(), accuracy: accuracySchema.default("exact"), after: z.string().max(20).optional() }),
  z.object({ kind: z.literal("expression"), value: typed, form: z.enum(["any", "expanded", "factorised", "simplified"]).default("any"), ...around }),
  /** "x > 3", "-2 <= x < 5". */
  z.object({ kind: z.literal("inequality"), value: z.string().regex(/^[^=<>]+(<=|>=|<|>)[^=<>]+((<=|<)[^=<>]+)?$/, "Write it as x > 3 or -2 <= x < 5") }),
  z.object({ kind: z.literal("choice"), options: z.array(z.string().min(1)).min(2).max(8), correct: z.number().int().min(0) }),
  /** A drawing, a proof or a reason. `model` is what a full answer looks like. */
  z.object({ kind: z.literal("written"), model: z.string().min(5) }),
]);

export const paperStepSchema = z.object({
  /** M: for a method. A: for an answer that needs the method. B: on its own. */
  code: z.enum(["M", "A", "B"]),
  marks: z.number().int().min(1).max(3),
  /** What earns it, in words a student can check their own page against. */
  text: z.string().min(5),
  latex: z.string().optional(),
});

const mediaSchema = z.object({ src: z.string().min(1), alt: z.string().min(3), caption: z.string().optional(), tone: z.enum(["ink", "color"]).optional() });
const tableSchema = z.object({ headers: z.array(z.string()).min(1), rows: z.array(z.array(z.string())).min(1) });

export const paperPartSchema = z
  .object({
    /** "a", "b", "c(i)". Empty for a question with one part. */
    label: z.string().regex(/^([a-h](\((i|ii|iii|iv|v)\))?)?$/),
    prompt: z.string().min(3),
    media: mediaSchema.optional(),
    marks: z.number().int().min(1).max(8),
    answer: paperAnswerSchema,
    working: z.array(paperStepSchema).min(1),
    /** Every section of the syllabus it tests, e.g. ["E2.5"]. */
    tests: z.array(z.string().regex(/^E[1-9]\.\d{1,2}$/)).min(1),
  })
  .superRefine((part, ctx) => {
    const sum = part.working.reduce((n, step) => n + step.marks, 0);
    if (sum !== part.marks) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `The working gives ${sum} marks and the part ${part.marks}`, path: ["working"] });
    const { answer } = part;
    if (answer.kind === "choice" && answer.correct >= answer.options.length) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "No such option", path: ["answer", "correct"] });
    if (answer.kind === "numbers" && answer.labels && answer.labels.length !== answer.values.length) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "One label for each value", path: ["answer", "labels"] });
    if (answer.kind === "number" && answer.range) {
      const n = readNumber(answer.value) ?? Number.NaN;
      if (!(answer.range[0] <= n && n <= answer.range[1])) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "The value is outside its own range", path: ["answer", "range"] });
    }
  });

export const paperQuestionSchema = z
  .object({
    id: z.string().regex(PAPER_ID, "Invalid id: {subtopicId}.w01"),
    subtopicId: z.string().regex(ID_PATTERNS.subtopic),
    objectiveIds: z.array(objectiveSchema.shape.id).min(1),
    /** Which paper it could be on: Paper 2 has no calculator, Paper 4 has one. */
    calculator: z.enum(["no", "yes", "either"]),
    difficulty: difficultySchema,
    /** Shared by every part. Empty when one part says it all. */
    stem: z.string().default(""),
    media: mediaSchema.optional(),
    table: tableSchema.optional(),
    parts: z.array(paperPartSchema).min(1).max(8),
    provenance: provenanceSchema,
  })
  .superRefine((q, ctx) => {
    if (!q.id.startsWith(`${q.subtopicId}.w`)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Id must be under its subtopicId", path: ["id"] });
    const labels = q.parts.map((part) => part.label);
    if (new Set(labels).size !== labels.length) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Two parts have the same label", path: ["parts"] });
    if (labels.length > 1 && labels.includes("")) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Every part needs a label when there are several", path: ["parts"] });
  });

export const paperQuestionFileSchema = z.object({ subtopicId: z.string().regex(ID_PATTERNS.subtopic), questions: z.array(paperQuestionSchema).min(1) });

export type PaperAnswer = z.infer<typeof paperAnswerSchema>;
export type PaperAccuracy = z.infer<typeof accuracySchema>;
export type PaperStep = z.infer<typeof paperStepSchema>;
export type PaperPart = z.infer<typeof paperPartSchema>;
export type PaperQuestion = z.infer<typeof paperQuestionSchema>;

export const marksOf = (question: Pick<PaperQuestion, "parts">): number => question.parts.reduce((n, part) => n + part.marks, 0);

/** What a student may see before marking: no answers, no working; only what sort of box to show. */
export type PublicPaperAnswer =
  | { kind: "number"; accuracy: PaperAccuracy; before?: string; after?: string }
  | { kind: "numbers"; count: number; labels?: string[]; after?: string }
  | { kind: "expression"; before?: string; after?: string }
  | { kind: "inequality" }
  | { kind: "choice"; options: string[] }
  | { kind: "written" };
export type PublicPaperPart = Omit<PaperPart, "answer" | "working" | "tests"> & { answer: PublicPaperAnswer };
export type PublicPaperQuestion = Omit<PaperQuestion, "parts" | "provenance" | "objectiveIds"> & { parts: PublicPaperPart[] };

export function toPublicAnswer(answer: PaperAnswer): PublicPaperAnswer {
  switch (answer.kind) {
    case "number":
      return { kind: "number", accuracy: answer.accuracy, before: answer.before, after: answer.after };
    case "numbers":
      return { kind: "numbers", count: answer.values.length, labels: answer.labels, after: answer.after };
    case "expression":
      return { kind: "expression", before: answer.before, after: answer.after };
    case "choice":
      return { kind: "choice", options: answer.options };
    default:
      return { kind: answer.kind };
  }
}

/** The only shape of a paper question that may reach the browser before it is marked. */
export function toPublicPaperQuestion(q: PaperQuestion): PublicPaperQuestion {
  const { id, subtopicId, calculator, difficulty, stem, media, table } = q;
  return { id, subtopicId, calculator, difficulty, stem, media, table, parts: q.parts.map(({ label, prompt, media: figure, marks, answer }) => ({ label, prompt, media: figure, marks, answer: toPublicAnswer(answer) })) };
}
