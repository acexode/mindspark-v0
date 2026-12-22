import { z } from "zod";
import { MAX_OBJECTS, structureProblem } from "./build";
import type { GeoObject } from "./types";

/** Exact objects as they arrive from the browser, a file or a content JSON: checked for shape, then for order. */
const id = z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,15}$/);
const coord = z.number().finite().min(-10_000).max(10_000);
const angle = z.number().finite().min(-50).max(50);
const base = { id, label: z.string().min(1).max(3).optional(), given: z.literal(true).optional() };
const radius = z.union([z.object({ len: z.number().positive().max(1_000) }).strict(), z.object({ from: id, to: id }).strict()]);

const geoObject = z.union([
  z.object({ ...base, k: z.literal("point"), x: coord, y: coord }),
  z.object({ ...base, k: z.literal("on"), of: id, t: coord }),
  z.object({ ...base, k: z.literal("meet"), a: id, b: id, n: z.union([z.literal(0), z.literal(1)]) }),
  z.object({ ...base, k: z.literal("mid"), a: id, b: id }),
  z.object({ ...base, k: z.enum(["segment", "ray", "line"]), a: id, b: id }),
  z.object({ ...base, k: z.literal("circle"), c: id, p: id }),
  z.object({ ...base, k: z.literal("arc"), c: id, r: radius, from: angle.optional(), to: angle.optional() }),
  z.object({ ...base, k: z.enum(["perp", "parallel"]), p: id, l: id }),
]);

export const geometrySchema = z
  .array(geoObject)
  .max(MAX_OBJECTS)
  .superRefine((objects, ctx) => {
    const problem = structureProblem(objects as GeoObject[]);
    if (problem) ctx.addIssue({ code: z.ZodIssueCode.custom, message: problem });
  }) as unknown as z.ZodType<GeoObject[], z.ZodTypeDef, unknown>;
