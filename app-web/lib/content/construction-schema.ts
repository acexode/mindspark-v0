import { z } from "zod";
import type { Target } from "@/lib/domain/board/geometry/check";
import { RELATIONS, VALUED, type RelationName } from "@/lib/domain/board/geometry/relations";
import { geometrySchema } from "@/lib/domain/board/geometry/schema";
import type { GeoObject } from "@/lib/domain/board/geometry/types";
import { ID_PATTERNS } from "./schema";

/**
 * Ruler-and-compasses tasks: `content/constructions/<subject>/<slug>.json`, ids `{subjectId}.construct.{slug}`.
 * Contract: docs/content-authoring-guide.md §8h. A task gives a starting drawing, the tools allowed, and the facts
 * that must be true of the finished one. `solution` is one correct drawing: validation checks that it passes, and
 * each step can show its part of it on the board.
 */
export const CONSTRUCTION_ID_PATTERN = /^(sec|ug)\.[a-z0-9]+(?:-[a-z0-9]+)*\.construct\.[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** What may be on the tray. A point and a meeting point are always there. */
export const CONSTRUCTION_TOOLS = ["segment", "ray", "line", "compass", "circle", "mid", "perp", "parallel"] as const;
export type ConstructionTool = (typeof CONSTRUCTION_TOOLS)[number];

const prose = z.string().trim().min(2);
const relationNames = Object.keys(RELATIONS) as [RelationName, ...RelationName[]];

const factSchema = z
  .object({
    rel: z.enum(relationNames),
    args: z.array(z.string().min(1).max(16)).min(2).max(6),
    value: z.number().positive().optional(),
    /** Said when this is the fact that is missing: what is right so far and what to look at, never the answer. */
    missing: prose.max(240),
  })
  .superRefine((fact, ctx) => {
    if (fact.args.length !== RELATIONS[fact.rel].refs) ctx.addIssue({ code: "custom", message: `${fact.rel} takes ${RELATIONS[fact.rel].refs} names` });
    if (VALUED.has(fact.rel) !== (fact.value !== undefined)) ctx.addIssue({ code: "custom", message: `${[...VALUED].join(", ")} need a value; nothing else takes one` });
  });

const targetSchema = z.object({
  as: z.string().regex(/^[a-z][A-Za-z0-9]{0,11}$/, "Name what is found with a small first letter"),
  find: z.enum(["line", "point", "circle"]),
  what: prose.max(120),
  must: z.array(factSchema).min(1).max(5),
});

export const constructionSchema = z.object({
  id: z.string().regex(CONSTRUCTION_ID_PATTERN, "Ids look like sec.mathematics.construct.angle-60"),
  subjectId: z.string().regex(ID_PATTERNS.subject),
  title: prose.max(60),
  /** One line for the card. */
  summary: prose.max(140),
  /** Where it sits in the list; the easiest first. */
  order: z.number().int().min(1).max(99),
  minutes: z.number().int().min(2).max(30),
  examinedBy: z.array(z.enum(["WAEC", "NECO"])).min(1),
  /** The subtopic a finished construction counts towards. */
  subtopicId: z.string().regex(ID_PATTERNS.subtopic),
  /** Other subtopics whose topic pages should list it too. */
  alsoOn: z.array(z.string().regex(ID_PATTERNS.subtopic)).max(3).default([]),
  /**
   * Phrases that mark a WAEC, NECO, JAMB or junior (NERDC) bank question in these subtopics as being about this construction, for a
   * "Construct it yourself" link. Whole phrases, no maths marks ("angle of 60°"), and never one that could fit another task.
   */
  practiceMatch: z.array(prose.min(8).max(80).regex(/^[^$\\]+$/, "Write it plainly, without $ or \\")).max(16).default([]),
  /** What to construct, as an exam would say it. */
  brief: prose.max(400),
  start: geometrySchema,
  tools: z.array(z.enum(CONSTRUCTION_TOOLS)).min(1),
  goal: z.array(targetSchema).min(1).max(6) as unknown as z.ZodType<Target[], z.ZodTypeDef, unknown>,
  steps: z.array(z.object({ text: prose.max(320), adds: z.array(z.string()).max(8) })).min(2).max(10),
  /** Everything the student could add, in order, that completes it. */
  solution: geometrySchema,
  why: prose.max(700),
  /** What an examiner looks for ("leave your arcs showing"). */
  examTip: prose.max(300),
});

export type Construction = z.infer<typeof constructionSchema>;

/** Everything but the solution, the goal and the steps' words; steps are shown one at a time by the server. */
export interface PublicConstruction {
  id: string;
  title: string;
  brief: string;
  start: GeoObject[];
  tools: ConstructionTool[];
  wants: string[];
  stepCount: number;
  examTip: string;
}

export function toPublicConstruction(task: Construction): PublicConstruction {
  return {
    id: task.id,
    title: task.title,
    brief: task.brief,
    start: task.start,
    tools: task.tools,
    wants: task.goal.map((t) => t.what),
    stepCount: task.steps.length,
    examTip: task.examTip,
  };
}
