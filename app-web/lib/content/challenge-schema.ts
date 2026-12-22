import { z } from "zod";
import { isUnitId, type UnitId } from "@/lib/domain/challenges/units";
import { ID_PATTERNS } from "./schema";
import { teachBackSchema } from "./teach-back-schema";

/**
 * Real-world learning challenges: one JSON file per challenge, `content/challenges/<level>/<slug>.json`, where level
 * is `sec` or `ug`. Id grammar: `{level}.challenge.{slug}`. Contract: docs/content-authoring-guide.md §8g.
 *
 * A challenge is a scenario with data (facts with units, tables, an optional picture) and three to eight stages of
 * known kinds, each tagged with the subtopics it uses. Everything but the closing explanation is marked by code.
 * `toPublicChallenge()` strips the answers, hints, solutions and rubrics before a challenge reaches the browser.
 */
const SLUG = "[a-z0-9]+(?:-[a-z0-9]+)*";
export const CHALLENGE_LEVELS = ["sec", "ug"] as const;
export type ChallengeLevel = (typeof CHALLENGE_LEVELS)[number];
export const CHALLENGE_ID_PATTERN = new RegExp(`^(sec|ug)\\.challenge\\.${SLUG}$`);

const prose = z.string().trim().min(2);
const unitId = z.string().refine(isUnitId, "Unknown unit (see lib/domain/challenges/units.ts)") as unknown as z.ZodType<UnitId>;
const subtopicId = z.string().regex(ID_PATTERNS.subtopic, "Invalid subtopic id");
const OPTION_IDS = ["a", "b", "c", "d"] as const;

const factSchema = z.object({
  /** camelCase handle, so a test can recompute every answer from the scenario's own numbers. */
  id: z.string().regex(/^[a-z][a-zA-Z0-9]*$/),
  label: prose.max(120),
  value: z.number(),
  unit: unitId,
  /** For a count: what is counted ("tiles per carton"). */
  noun: z.string().trim().min(1).max(30).optional(),
});

const tableSchema = z.object({
  title: prose.max(80),
  columns: z.array(prose.max(40)).min(2).max(6),
  rows: z.array(z.array(z.union([z.string().max(80), z.number()]))).min(1).max(12),
  note: prose.max(200).optional(),
});

const stageBase = {
  id: z.string().regex(/^s[1-8]$/, "Stage ids are s1 to s8"),
  /** A few words for the stage rail: "Floor area". */
  title: prose.max(40),
  prompt: prose.max(700),
  /** One to three hints, smallest first. Each costs XP, never marks. */
  hints: z.array(prose.max(300)).min(1).max(3),
  /** The worked solution, shown once the stage is settled. */
  solution: prose.max(1200),
  /** The subtopics this stage uses. Mastery evidence goes to each one. */
  conceptIds: z.array(subtopicId).min(1).max(3),
};

const toleranceSchema = z
  .object({ absolute: z.number().positive().optional(), percent: z.number().positive().max(10).optional() })
  .refine((t) => t.absolute !== undefined || t.percent !== undefined, "Give an absolute or a percent tolerance");

const numericStage = z.object({
  ...stageBase,
  kind: z.literal("numeric"),
  /** The exact working value; with `rounding`, the student must give it rounded. */
  answer: z.number(),
  unit: unitId,
  /** Units offered in the picker; default: every unit of the answer's family. Must include `unit`. */
  units: z.array(unitId).min(1).max(6).optional(),
  tolerance: toleranceSchema.optional(),
  rounding: z.object({ mode: z.enum(["up", "down", "nearest"]), step: z.number().positive(), why: prose.max(200) }).optional(),
  noun: z.string().trim().min(1).max(30).optional(),
  /** Full marks on the first try, half on the second. */
  marks: z.number().int().min(1).max(6).default(2),
});

const mcqStage = z.object({
  ...stageBase,
  kind: z.literal("mcq"),
  options: z.array(z.object({ id: z.enum(OPTION_IDS), text: prose.max(240) })).min(3).max(4),
  correctOptionId: z.enum(OPTION_IDS),
  marks: z.number().int().min(1).max(4).default(1),
});

const orderStage = z.object({
  ...stageBase,
  kind: z.literal("order"),
  /** In the right order. The page shows them in a fixed shuffle. */
  items: z.array(z.object({ id: z.string().regex(/^[a-h]$/), text: prose.max(160) })).min(3).max(7),
  marks: z.number().int().min(1).max(4).default(2),
});

const shortStage = z.object({
  ...stageBase,
  kind: z.literal("short"),
  /** Guide points, one mark each, found by the same phrase check as Teach Me Back. */
  points: z.array(z.object({ id: z.string().regex(/^kp[1-9]$/), text: prose.max(200), accept: z.array(z.string().trim().min(2).max(60)).min(1).max(12) })).min(2).max(6),
  /** Marks available; fewer than the points when the prompt asks for "two of" them. Default: one per point. */
  marks: z.number().int().min(1).max(6).optional(),
  modelAnswer: prose.max(800),
});

const choiceStage = z.object({
  ...stageBase,
  kind: z.literal("choice"),
  /** Several defensible answers: each scored 0 to 3 by the rubric, with feedback that says why. */
  options: z.array(z.object({ id: z.enum(OPTION_IDS), text: prose.max(240), score: z.number().int().min(0).max(3), feedback: prose.max(400) })).min(2).max(4),
  /** Reasons the student picks to back the choice; a reason earns a mark when it supports the option chosen. */
  reasons: z.array(z.object({ id: z.string().regex(/^r[1-8]$/), text: prose.max(200), supports: z.array(z.enum(OPTION_IDS)).max(4) })).min(3).max(8),
  pickReasons: z.number().int().min(1).max(3),
});

export const challengeStageSchema = z.discriminatedUnion("kind", [numericStage, mcqStage, orderStage, shortStage, choiceStage]);

export const challengeSchema = z
  .object({
    id: z.string().regex(CHALLENGE_ID_PATTERN, "Invalid challenge id"),
    level: z.enum(CHALLENGE_LEVELS),
    title: prose.max(70),
    /** One line for the card. */
    summary: prose.max(170),
    /** The class the numbers suit: SS1–SS3, JSS3, or Year1–Year5. */
    classLevel: z.string().regex(/^(JSS[1-3]|SS[1-3]|Year[1-6])$/),
    minutes: z.number().int().min(10).max(90),
    scenario: z.object({
      /** Who, where, and what they need: the story, in the second person or about a named person. */
      setting: prose.max(1200),
      facts: z.array(factSchema).max(16).default([]),
      tables: z.array(tableSchema).max(3).default([]),
      image: z.object({ src: z.string().regex(/^\/challenges\/[a-z0-9-]+\.(svg|png|jpg|webp)$/), alt: prose.max(300), caption: prose.max(160).optional() }).optional(),
    }),
    stages: z.array(challengeStageSchema).min(3).max(8),
    /** The optional closing box, marked like Teach Me Back. */
    explain: teachBackSchema,
  })
  .superRefine((c, ctx) => {
    const issue = (message: string, path: (string | number)[]) => ctx.addIssue({ code: z.ZodIssueCode.custom, message, path });
    if (!c.id.startsWith(`${c.level}.challenge.`)) issue("id must start with the level then .challenge.", ["id"]);
    c.stages.forEach((s, i) => {
      if (s.id !== `s${i + 1}`) issue(`Stage ${i + 1} must have id s${i + 1}`, ["stages", i, "id"]);
      if (s.kind === "numeric" && s.units && !s.units.includes(s.unit)) issue("units must include the answer's unit", ["stages", i, "units"]);
      if (s.kind === "mcq") {
        if (s.options.map((o) => o.id).join("") !== "abcd".slice(0, s.options.length)) issue("Options must be a, b, c (and d), in order", ["stages", i, "options"]);
        if (!s.options.some((o) => o.id === s.correctOptionId)) issue("correctOptionId is not one of the options", ["stages", i, "correctOptionId"]);
      }
      if (s.kind === "order" && s.items.map((o) => o.id).join("") !== "abcdefgh".slice(0, s.items.length)) issue("Items are a, b, c… in the right order", ["stages", i, "items"]);
      if (s.kind === "short" && s.marks !== undefined && s.marks > s.points.length) issue("marks cannot exceed the number of points", ["stages", i, "marks"]);
      if (s.kind === "choice") {
        const ids = s.options.map((o) => o.id);
        if (ids.join("") !== "abcd".slice(0, ids.length)) issue("Options must be a, b, c (and d), in order", ["stages", i, "options"]);
        if (s.options.filter((o) => o.score === 3).length < 2) issue("A choice stage needs at least two defensible options scoring 3", ["stages", i, "options"]);
        if (s.reasons.some((r) => r.supports.some((o) => !ids.includes(o)))) issue("A reason supports an option that does not exist", ["stages", i, "reasons"]);
        if (s.reasons.map((r) => r.id).join(",") !== s.reasons.map((_, k) => `r${k + 1}`).join(",")) issue("Reasons are r1, r2… in order", ["stages", i, "reasons"]);
        for (const o of s.options) {
          if (o.score === 3 && s.reasons.filter((r) => r.supports.includes(o.id)).length < s.pickReasons) issue(`Option ${o.id} scores 3 but has fewer than ${s.pickReasons} supporting reasons`, ["stages", i, "reasons"]);
        }
      }
    });
    const factIds = c.scenario.facts.map((f) => f.id);
    if (new Set(factIds).size !== factIds.length) issue("Two facts share an id", ["scenario", "facts"]);
  });

export type Challenge = z.infer<typeof challengeSchema>;
export type ChallengeStage = z.infer<typeof challengeStageSchema>;
export type NumericStage = z.infer<typeof numericStage>;
export type McqStage = z.infer<typeof mcqStage>;
export type OrderStage = z.infer<typeof orderStage>;
export type ShortStage = z.infer<typeof shortStage>;
export type ChoiceStage = z.infer<typeof choiceStage>;
export type ChallengeFact = z.infer<typeof factSchema>;
