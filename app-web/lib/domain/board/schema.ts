import { z } from "zod";
import { geometrySchema } from "./geometry/schema";
import { HIGHLIGHTS, INKS, PAPERS, type Board, type BoardDoc } from "./types";

/** Limits on one board. A very full board is about 150 KB; past the cap the student is told, and nothing is lost. */
export const MAX_DOC_BYTES = 600_000;
export const MAX_ITEMS = 3_000;
export const MAX_CURVES = 8;
export const MAX_TITLE = 80;
export const MAX_TEXT = 600;
export const MAX_LATEX = 200;

const id = z.string().regex(/^[A-Za-z0-9_-]{1,24}$/);
const n = z.number().finite().min(-10_000).max(10_000);
const vec = z.object({ x: n, y: n });
const ink = z.enum(INKS);
const width = z.number().positive().max(20);

const stroke = z.object({
  id,
  k: z.enum(["pen", "marker"]),
  ink: z.enum([...INKS, ...HIGHLIGHTS]),
  w: width,
  pts: z
    .array(n)
    .min(3)
    .max(30_000)
    .refine((p) => p.length % 3 === 0, "points come in threes"),
});
const item = z.union([
  stroke,
  z.object({ id, k: z.enum(["line", "arrow"]), ink, w: width, a: vec, b: vec }),
  z.object({ id, k: z.enum(["rect", "ellipse"]), ink, w: width, a: vec, b: vec }),
  z.object({
    id,
    k: z.enum(["text", "maths"]),
    ink,
    at: vec,
    text: z.string().min(1).max(MAX_TEXT),
    size: z.number().positive().max(40),
    box: z.object({ w: z.number().min(0).max(2_000), h: z.number().min(0).max(2_000) }),
  }),
]);

const yes = z.literal(true).optional();

export const boardDocSchema = z
  .object({
    v: z.literal(1),
    paper: z.enum(PAPERS),
    items: z.array(item).max(MAX_ITEMS),
    geo: geometrySchema,
    curves: z.array(z.object({ id, latex: z.string().trim().min(1).max(MAX_LATEX), ink, hidden: yes })).max(MAX_CURVES),
    axes: z.object({ x: z.number().positive().max(10_000), y: z.number().positive().max(10_000) }),
    degrees: yes,
    marks: z.object({ axes: yes, turns: yes, meets: yes }).optional(),
    shade: z.literal("unwanted").optional(),
  })
  .refine((doc) => JSON.stringify(doc).length <= MAX_DOC_BYTES, "too big") as unknown as z.ZodType<BoardDoc, z.ZodTypeDef, unknown>;

export const boardLinkSchema = z.object({ kind: z.enum(["question", "workspace", "construction", "homework"]), ref: z.string().regex(/^[a-z0-9:.-]{3,220}$/i) });

export const BOARD_ID = /^[bk]-[a-z0-9]{8,32}$/;

/** What the browser sends to save a board. */
export const saveSchema = z.object({
  title: z.string().trim().max(MAX_TITLE).optional(),
  doc: boardDocSchema,
  /** The revision this drawing started from; 0 for a sketch that has never been saved. */
  rev: z.number().int().min(0),
  link: boardLinkSchema.optional(),
});

export const boardSchema = z.object({
  id: z.string().regex(BOARD_ID),
  title: z.string().max(MAX_TITLE),
  link: boardLinkSchema.optional(),
  doc: boardDocSchema,
  createdAt: z.string().min(10).max(40),
  updatedAt: z.string().min(10).max(40),
  rev: z.number().int().min(0),
}) as unknown as z.ZodType<Board, z.ZodTypeDef, unknown>;
