import { z } from "zod";

/**
 * The learning evidence log: what a student did, one small event per line, per profile. Events carry ids only,
 * never question text or answers typed by the student, so the log stays small and holds nothing a page would
 * need to hide. Short keys on purpose: a busy student writes tens of thousands of these.
 *
 * The schema doubles as the parser's guard: a line that does not match is skipped and reported, never fatal.
 */
export const ANSWER_SOURCES = ["lesson", "practice", "quiz", "utme", "ssce", "notebook", "lab", "challenge", "arena", "workspace", "homework", "construction", "class-test", "igcse"] as const;
export type AnswerSource = (typeof ANSWER_SOURCES)[number];

const at = z.string().min(10);
const id = z.string().min(1).max(200);
const count = z.number().int().nonnegative();

const answerEvent = z.object({
  k: z.literal("answer"),
  at,
  /** Question id. */
  q: id,
  /** Subtopic id: mastery is per subtopic, so every answer names one. */
  sub: id,
  ok: z.boolean(),
  /** The chosen option id, when the question has options and one was chosen. Absent for a blank or a typed answer. */
  opt: z.string().regex(/^[a-h]$/).optional(),
  src: z.enum(ANSWER_SOURCES),
  conf: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  /** Time on the question in milliseconds, when the surface measured it. */
  ms: count.optional(),
  hints: count.optional(),
  tries: count.optional(),
});

const lessonEvent = z.object({ k: z.literal("lesson"), at, sub: id });
const tutorEvent = z.object({ k: z.literal("tutor"), at, sub: id.optional(), mode: z.string().min(1).max(40), helpful: z.boolean().optional() });
const teachbackEvent = z.object({ k: z.literal("teachback"), at, sub: id, score: z.number(), missing: z.array(z.string()) });
/** A misconception's status changed (lib/domain/misconceptions). "dismissed" is a false alarm from the check. */
const misconceptionEvent = z.object({ k: z.literal("misconception"), at, id, status: z.enum(["suspected", "confirmed", "resolved", "dismissed"]) });
/**
 * A worked-example walkthrough: one event for each prediction the server checked (`act: "predict"`, with the
 * step index, the option picked and whether it was right), and one when the last step is on screen (`act: "end"`).
 * Evidence only: a walkthrough never changes mastery.
 */
const workedExampleEvent = z.object({
  k: z.literal("worked-example"),
  at,
  sub: id,
  /** Worked example id, `{subtopicId}.weNN`. */
  ex: id,
  act: z.enum(["predict", "end"]),
  step: count.optional(),
  ok: z.boolean().optional(),
  opt: z.string().regex(/^[a-d]$/).optional(),
});
const examEvent = z.object({ k: z.literal("exam"), at, session: id, kind: z.string().min(1).max(40) });
/**
 * Progress brought in from a `.mindspark` file (another device). Provenance only: it counts nothing itself, but it
 * dates the moment everything before it arrived, and how much came, so a teacher or parent can see it.
 */
const importEvent = z.object({ k: z.literal("import"), at, from: at, events: count, answers: count });

/**
 * What compaction leaves behind for events older than its cut-off: exact counts, per subtopic (or with no `sub`
 * for events that had none). `at` is the cut-off; everything counted happened before it, from `from` on.
 */
const summaryEvent = z.object({
  k: z.literal("summary"),
  at,
  from: at,
  sub: id.optional(),
  answers: count,
  correct: count,
  lessons: count,
  tutor: count,
  teachback: count,
  exams: count,
});

export const evidenceEventSchema = z.discriminatedUnion("k", [
  answerEvent,
  lessonEvent,
  tutorEvent,
  teachbackEvent,
  workedExampleEvent,
  misconceptionEvent,
  examEvent,
  importEvent,
  summaryEvent,
]);

export type EvidenceEvent = z.infer<typeof evidenceEventSchema>;
export type EvidenceKind = EvidenceEvent["k"];
export type AnswerEvent = z.infer<typeof answerEvent>;
export type SummaryEvent = z.infer<typeof summaryEvent>;
export type WorkedExampleEvent = z.infer<typeof workedExampleEvent>;

export interface EvidenceQuery {
  /** ISO time; only events at or after it. Summaries are dated by their cut-off. */
  since?: string;
  kinds?: readonly EvidenceKind[];
  /** e.g. "sec.mathematics": only events whose subtopic or misconception belongs to that subject. */
  subjectId?: string;
}
