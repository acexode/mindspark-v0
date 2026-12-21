import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { gradingScaleBase, gradingScaleSchema } from "@/lib/domain/academic-planning/schema";
import type { GradingScale } from "@/lib/domain/academic-planning/types";
import { CONTENT_ROOT } from "./loader";

/**
 * Grading scales (`content/grading-scales/*.json`): grade letters, points and score bands, and the classes of
 * degree, per kind of institution. Content, not code, so a school's handbook can be matched without a release.
 * Each stays `"checked": false` until a person confirms it against an institution's handbook.
 */

const SCALES_DIR = path.join(CONTENT_ROOT, "grading-scales");

/** Content scales are stricter than a student's own: every grade has a score band, the lowest starting at 0. */
export const contentScaleSchema = gradingScaleBase
  .extend({ institutionType: z.enum(["university", "polytechnic"]), order: z.number().int().nonnegative() })
  .superRefine((scale, ctx) => {
    const checked = gradingScaleSchema.safeParse(scale);
    if (!checked.success) for (const issue of checked.error.issues) ctx.addIssue(issue);
    if (scale.grades.some((g) => g.min === undefined)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Every grade needs a score band (min)", path: ["grades"] });
    if (scale.grades.at(-1)?.min !== 0) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "The lowest grade must start at 0", path: ["grades"] });
    if (scale.grades.at(-1)?.point !== 0) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "The lowest grade should carry 0 points", path: ["grades"] });
    if (scale.classes.length === 0) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "A content scale needs its classes", path: ["classes"] });
  });

export interface GradingScaleContent {
  scales: GradingScale[];
  errors: Array<{ file: string; message: string }>;
}

export function buildGradingScales(dir = SCALES_DIR): GradingScaleContent {
  const errors: GradingScaleContent["errors"] = [];
  const found: Array<GradingScale & { order: number }> = [];
  if (!existsSync(dir)) return { scales: [], errors: [{ file: "grading-scales", message: "Folder is missing" }] };
  for (const name of readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
    const file = `grading-scales/${name}`;
    let raw: unknown;
    try {
      raw = JSON.parse(readFileSync(path.join(dir, name), "utf-8"));
    } catch (error) {
      errors.push({ file, message: `Invalid JSON: ${(error as Error).message}` });
      continue;
    }
    const parsed = contentScaleSchema.safeParse(raw);
    if (!parsed.success) {
      errors.push({ file, message: parsed.error.issues.map((i) => `${i.path.join(".") || "root"}: ${i.message}`).join("; ") });
      continue;
    }
    if (`${parsed.data.id}.json` !== name) errors.push({ file, message: `File name must match id (${parsed.data.id}.json)` });
    if (found.some((s) => s.id === parsed.data.id)) errors.push({ file, message: `Duplicate scale id ${parsed.data.id}` });
    else found.push(parsed.data as GradingScale & { order: number });
  }
  if (found.length === 0 && errors.length === 0) errors.push({ file: "grading-scales", message: "No scales found" });
  const scales = found.sort((a, b) => a.order - b.order).map((scale): GradingScale => {
    const copy: Partial<typeof scale> = { ...scale };
    delete copy.order;
    return copy as GradingScale;
  });
  return { scales, errors };
}

let cached: GradingScaleContent | null = null;
let cachedAt = 0;

export function getGradingScales(): GradingScale[] {
  if (!cached || (process.env.NODE_ENV === "development" && Date.now() - cachedAt > 2_000)) {
    cached = buildGradingScales();
    cachedAt = Date.now();
  }
  return cached.scales;
}

export function gradingScale(id: string): GradingScale | null {
  return getGradingScales().find((s) => s.id === id) ?? null;
}

/** Called from validateContent. */
export function validateGradingScales(): Array<{ scope: string; message: string }> {
  return buildGradingScales().errors.map((e) => ({ scope: e.file, message: e.message }));
}
