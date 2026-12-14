import { z } from "zod";
import { ID_PATTERNS } from "./schema";

/** Contracts for content/exams/utme/. The exam layout and syllabus are data, never code. */

const subjectId = z.string().regex(ID_PATTERNS.subject, "Invalid subject id");
const subtopicId = z.string().regex(ID_PATTERNS.subtopic, "Invalid subtopic id");
export const UTME_LINE_ID = /^utme\.[a-z0-9]+(?:-[a-z0-9]+)*\.[a-z0-9]+(?:-[a-z0-9]+)*$/;
const lineId = z.string().regex(UTME_LINE_ID, "Invalid syllabus line id");
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

export const utmePartSchema = z.object({
  id: slug,
  label: z.string().min(2),
  lineIds: z.array(lineId).min(1),
  count: z.number().int().positive(),
});

export const utmeExamSubjectSchema = z.object({
  subjectId,
  displayName: z.string().min(2),
  /** File name (without .json) under content/exams/utme/syllabus/. */
  syllabus: slug,
  questionCount: z.number().int().positive(),
  /** Fixed sections, as Use of English has. Subjects without parts are weighted by past-paper frequency. */
  parts: z.array(utmePartSchema).optional(),
});

export const utmeExamSchema = z
  .object({
    id: z.literal("utme"),
    name: z.string(),
    board: z.literal("JAMB"),
    durationMinutes: z.number().int().positive(),
    subjectMaxScore: z.number().int().positive(),
    optionsPerQuestion: z.number().int().min(2).max(8),
    penaltyForWrong: z.number().min(0),
    defaultExamMonthDay: z.string().regex(/^\d{2}-\d{2}$/),
    targetTotal: z.number().int().positive(),
    promiseTotal: z.number().int().positive(),
    compulsorySubjectId: subjectId,
    /** File name (without .json) under content/exams/utme/novels/: the reading text for the coming exam. */
    setNovel: slug.optional(),
    subjects: z.array(utmeExamSubjectSchema).min(4),
  })
  .superRefine((exam, ctx) => {
    exam.subjects.forEach((s, i) => {
      if (s.parts && s.parts.reduce((n, p) => n + p.count, 0) !== s.questionCount) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Part counts must add up to questionCount", path: ["subjects", i, "parts"] });
      }
    });
  });

export const utmeCombinationsSchema = z.object({
  note: z.string(),
  courses: z
    .array(
      z.object({
        id: slug,
        name: z.string().min(2),
        faculty: z.string().min(2),
        subjectIds: z.array(subjectId).length(3),
      }),
    )
    .min(1),
});

/** Syllabus files share one shape across exams; only the line-id prefix differs (utme., ssce.). */
export function examSyllabusSchemas(linePattern: RegExp) {
  const line = z.object({
    id: z.string().regex(linePattern, "Invalid syllabus line id"),
    title: z.string().min(2),
    objectives: z.array(z.string().min(2)).default([]),
    subtopicIds: z.array(subtopicId).min(1),
    /** How many questions in the imported past papers fall under this line. Drives topic weights. */
    pastPaperCount: z.number().int().min(0),
  });
  const syllabus = z.object({
    subjectId,
    name: z.string().min(2),
    source: z.object({ title: z.string(), url: z.string().url() }),
    sections: z.array(z.object({ id: slug, name: z.string().min(2), lines: z.array(line).min(1) })).min(1),
  });
  return { line, syllabus };
}

const utmeSyllabus = examSyllabusSchemas(UTME_LINE_ID);
export const utmeSyllabusLineSchema = utmeSyllabus.line;
export const utmeSyllabusSchema = utmeSyllabus.syllabus;

/**
 * The set novel's study pack (content/exams/utme/novels/<slug>.json). Our own summaries and notes,
 * never the book's text. `checkedAgainstBook` stays false until a person has checked the pack
 * against a copy; until then its questions are practice on the novel page only, never in mocks.
 */
export const utmeNovelSchema = z.object({
  id: slug,
  title: z.string().min(2),
  author: z.string().min(2),
  publisher: z.string().optional(),
  examYears: z.array(z.number().int().min(2020)).min(1),
  replaces: z.string().optional(),
  checkedAgainstBook: z.boolean(),
  sources: z.array(z.object({ title: z.string().min(2), url: z.string().url() })).min(1),
  overview: z.string().min(80),
  narrator: z.string().min(10),
  setting: z.string().min(10),
  /** The subtopic whose questions belong to this novel. */
  questionSubtopicId: subtopicId,
  /** The syllabus line these questions count toward once the pack is checked against the book. */
  lineId,
  chapters: z
    .array(
      z.object({
        number: z.number().int().positive(),
        title: z.string().min(2),
        summary: z.string().min(40),
        keyPoints: z.array(z.string().min(5)).min(1),
        questionIds: z.array(z.string()).default([]),
      }),
    )
    .min(1),
  characters: z
    .array(
      z.object({
        name: z.string().min(2),
        role: z.string().min(5),
        traits: z.array(z.string().min(2)).min(1),
        chapters: z.array(z.number().int().positive()).min(1),
        major: z.boolean().default(false),
      }),
    )
    .min(1),
  themes: z.array(z.object({ name: z.string().min(2), explanation: z.string().min(20), chapters: z.array(z.number().int().positive()) })).min(1),
  /** Parables, symbols and images the guides agree on. */
  devices: z.array(z.object({ name: z.string().min(2), chapter: z.number().int().positive(), explanation: z.string().min(20) })).default([]),
});

export type UtmeNovel = z.infer<typeof utmeNovelSchema>;
export type UtmeExam = z.infer<typeof utmeExamSchema>;
export type UtmeExamSubject = z.infer<typeof utmeExamSubjectSchema>;
export type UtmePart = z.infer<typeof utmePartSchema>;
export type UtmeCombinations = z.infer<typeof utmeCombinationsSchema>;
export type UtmeCourse = UtmeCombinations["courses"][number];
export type UtmeSyllabus = z.infer<typeof utmeSyllabusSchema>;
export type UtmeSyllabusLine = z.infer<typeof utmeSyllabusLineSchema>;
