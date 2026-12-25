import { z } from "zod";
import type { ReportCard } from "@/lib/domain/school-results/types";
import { MAX_KEPT } from "./kept";
import type { KeptCard } from "./types";

/** A report card as a `.mindspark` file may carry it. Ceilings far above any real card, so a forged file can't grow a profile without bound. */
const words = (max: number) => z.string().max(max);
const mark = z.union([z.number().min(0).max(1000), z.literal("absent"), z.null()]);
const percent = z.number().min(0).max(100);
const place = z.number().int().min(1).max(2000);
const list = <T extends z.ZodTypeAny>(item: T, max: number) => z.array(item).max(max);
const comment = z.object({ text: words(2000), by: words(120) }).nullable();

const subject = z.object({
  key: words(120),
  name: words(120),
  subjectId: words(200).optional(),
  marks: z.record(words(60), mark).refine((r) => Object.keys(r).length <= 20, "too many marks"),
  total: percent,
  grade: words(12),
  remark: words(60),
  position: place.optional(),
  classAverage: percent.optional(),
  highest: percent.optional(),
  lowest: percent.optional(),
  terms: list(percent.nullable(), 6).optional(),
  yearAverage: percent.optional(),
});

export const reportCardSchema = z.object({
  v: z.literal(1),
  school: z.object({ name: words(160), town: words(120), region: words(120), motto: words(200).optional(), address: words(300).optional(), phone: words(60).optional(), email: words(200).optional() }),
  student: z.object({ name: words(160), admissionNo: words(60).nullable() }),
  className: words(80),
  level: words(40),
  year: words(20),
  term: z.number().int().min(0).max(5),
  termName: words(60),
  parts: list(z.object({ key: words(60), name: words(80), max: z.number().positive().max(100) }), 12),
  bands: list(z.object({ grade: words(12), min: percent, remark: words(60) }), 20),
  subjects: list(subject, 40),
  total: z.number().min(0).max(10_000),
  outOf: z.number().min(0).max(10_000),
  average: percent,
  classSize: z.number().int().min(0).max(2000),
  position: place.optional(),
  classAverage: percent.optional(),
  classHighest: percent.optional(),
  classLowest: percent.optional(),
  yearAverage: percent.optional(),
  yearSoFar: z.literal(true).optional(),
  overall: z.object({ grade: words(12), remark: words(60) }).optional(),
  ratings: list(z.object({ name: words(80), value: z.number().min(0).max(10), group: words(80).optional() }), 30),
  attendance: z.object({ opened: z.number().min(0).max(400), present: z.number().min(0).max(400), late: z.number().min(0).max(400), absent: z.number().min(0).max(400) }).nullable(),
  teacherComment: comment,
  headComment: comment,
  nextTermStarts: words(10).nullable(),
  termEnded: words(10).optional(),
  publishedAt: words(40),
  corrections: list(z.object({ at: words(40), said: words(400) }), 300),
}) satisfies z.ZodType<ReportCard>;

export const keptCardsSchema = z.array(z.object({ schoolId: words(80), sheetId: z.string().regex(/^[\w-]{1,80}$/), card: reportCardSchema, keptAt: words(40), broughtIn: z.literal(true).optional() })).max(MAX_KEPT) satisfies z.ZodType<KeptCard[]>;
