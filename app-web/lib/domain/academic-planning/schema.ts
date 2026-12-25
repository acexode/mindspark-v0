import { z } from "zod";
import { SECONDARY_CLASS_LEVELS } from "@/lib/domain/student/types";
import { keptCardsSchema } from "@/lib/domain/school-cards/schema";
import type { AcademicsState, GradingScale, TermResultsState } from "./types";

/**
 * Checks for what the browser sends and what an imported file carries. Every list has a ceiling far above a real
 * student's, so a forged request cannot grow a profile without bound. The content scales add stricter rules on top
 * (lib/content/grading-scale-schema.ts).
 */

const text = (max: number) => z.string().trim().min(1).max(max);
const localId = z.string().regex(/^[a-z0-9-]{1,40}$/);
const gradeName = z.string().trim().min(1).max(4);

export const scaleGradeSchema = z.object({
  grade: gradeName,
  point: z.number().min(0).max(10),
  min: z.number().min(0).max(100).optional(),
});

export const degreeClassSchema = z.object({ name: text(60), min: z.number().min(0).max(10) });

function checkScale(scale: { grades: Array<{ grade: string; point: number; min?: number }>; classes: Array<{ min: number }>; maxPoint: number }, ctx: z.RefinementCtx) {
  const names = scale.grades.map((g) => g.grade.toUpperCase());
  if (new Set(names).size !== names.length) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Each grade needs its own letter", path: ["grades"] });
  if (scale.grades.some((g, i) => i > 0 && g.point > scale.grades[i - 1].point)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Grades must run from the most points to the fewest", path: ["grades"] });
  if (scale.grades.some((g) => g.point > scale.maxPoint)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "A grade has more points than the scale's maximum", path: ["grades"] });
  if (scale.grades[0] && scale.grades[0].point !== scale.maxPoint) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "The top grade should carry the maximum points", path: ["maxPoint"] });
  const mins = scale.grades.map((g) => g.min);
  if (mins.some((m) => m !== undefined) && mins.some((m, i) => m === undefined || (i > 0 && m >= (mins[i - 1] ?? 101)))) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Score bands must be given for every grade, highest first", path: ["grades"] });
  }
  if (scale.classes.some((c, i) => c.min > scale.maxPoint || (i > 0 && c.min >= scale.classes[i - 1].min))) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Classes must run from highest to lowest, within the scale", path: ["classes"] });
  }
}

export const gradingScaleBase = z.object({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(60),
  name: text(80),
  shortName: text(40),
  institutionType: z.enum(["university", "polytechnic", "custom"]),
  maxPoint: z.number().positive().max(10),
  grades: z.array(scaleGradeSchema).min(2).max(15),
  classes: z.array(degreeClassSchema).max(8),
  checked: z.boolean(),
  note: z.string().max(400).optional(),
});

export const gradingScaleSchema = gradingScaleBase.superRefine(checkScale);

export const courseResultSchema = z.object({
  id: localId,
  courseId: z.string().max(200).optional(),
  code: z.string().trim().max(12).optional(),
  title: text(120),
  units: z.number().int().min(0).max(30),
  grade: gradeName.nullable(),
  expected: gradeName.optional(),
});

export const semesterSchema = z.object({
  id: localId,
  year: z.number().int().min(1).max(7),
  semester: z.union([z.literal(1), z.literal(2)]),
  results: z.array(courseResultSchema).max(40),
});

export const academicsSchema = z.object({
  scaleId: z.string().max(60),
  customScale: gradingScaleSchema.optional(),
  semesters: z.array(semesterSchema).max(20),
  targetCgpa: z.number().min(0).max(10).optional(),
  plan: z.object({ totalSemesters: z.number().int().min(1).max(20), unitsPerSemester: z.number().int().min(1).max(60) }).optional(),
  updatedAt: z.string().max(40),
});

export const termScoreSchema = z.object({
  subjectId: z.string().max(200).optional(),
  name: text(80),
  score: z.number().min(0).max(100).nullable(),
});

export const schoolTermSchema = z.object({
  id: localId,
  classLevel: z.enum(SECONDARY_CLASS_LEVELS),
  term: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  results: z.array(termScoreSchema).max(30),
});

export const termResultsSchema = z.object({
  terms: z.array(schoolTermSchema).max(24),
  fromSchool: keptCardsSchema.optional(),
  ssceTargets: z.record(z.string().max(200), gradeName).refine((r) => Object.keys(r).length <= 30, "too many targets").optional(),
  updatedAt: z.string().max(40),
});

/** Typed parse helpers: the zod output matches the domain types, checked here once. */
export function parseAcademics(value: unknown): AcademicsState | null {
  const parsed = academicsSchema.safeParse(value);
  return parsed.success ? (parsed.data as AcademicsState) : null;
}

export function parseTermResults(value: unknown): TermResultsState | null {
  const parsed = termResultsSchema.safeParse(value);
  return parsed.success ? (parsed.data as TermResultsState) : null;
}

export function parseGradingScale(value: unknown): GradingScale | null {
  const parsed = gradingScaleSchema.safeParse(value);
  return parsed.success ? (parsed.data as GradingScale) : null;
}
