import { z } from "zod";
import { ID_PATTERNS } from "./schema";
import { examSyllabusSchemas } from "./utme-schema";

/** Contracts for content/exams/ssce/: the WAEC/NECO paper layouts and syllabus mapping. Data, never code. */

const subjectId = z.string().regex(ID_PATTERNS.subject, "Invalid subject id");
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const SSCE_LINE_ID = /^ssce\.[a-z0-9]+(?:-[a-z0-9]+)*\.[a-z0-9]+(?:-[a-z0-9]+)*$/;

const theorySectionSchema = z
  .object({
    label: z.string().min(2),
    /** Questions printed in the section. */
    set: z.number().int().positive(),
    /** Questions the candidate answers. */
    answer: z.number().int().positive(),
    note: z.string().optional(),
  })
  .refine((s) => s.answer <= s.set, { message: "answer cannot exceed set" });

export const ssceExamSubjectSchema = z.object({
  subjectId,
  displayName: z.string().min(2),
  /** File name (without .json) under content/exams/ssce/syllabus/. */
  syllabus: slug,
  objective: z.object({ paper: z.string().min(2), questionCount: z.number().int().positive(), minutes: z.number().int().positive() }),
  theory: z.object({
    paper: z.string().min(2),
    minutes: z.number().int().positive(),
    sections: z.array(theorySectionSchema).min(1),
  }),
  /** Practical, alternative-to-practical or orals papers we do not model, described for the student. */
  otherPapers: z.array(z.object({ paper: z.string().min(2), name: z.string().min(2), note: z.string().min(5) })).default([]),
  /** Where NECO differs from WAEC for this subject. */
  necoNote: z.string().optional(),
  /** This subject's objective share when it differs from the exam-wide one. */
  objectiveShare: z.number().min(0.1).max(0.9).optional(),
  /** False until a person has checked the layout against the current WAEC syllabus. */
  layoutChecked: z.boolean(),
});

export const ssceExamSchema = z
  .object({
    id: z.literal("ssce"),
    name: z.string(),
    boards: z.array(z.enum(["WAEC", "NECO"])).min(1),
    optionsPerQuestion: z.number().int().min(2).max(8),
    penaltyForWrong: z.number().min(0),
    /** Highest band first. `min` is the lowest percentage that earns the grade. */
    grades: z.array(z.object({ grade: z.string().min(2), min: z.number().min(0).max(100), label: z.string().min(2) })).min(2),
    creditGrade: z.string().min(2),
    /** How the papers combine into the grade, shown on the hub. */
    note: z.string().min(10),
    /**
     * Roughly how much of a subject's grade the objective paper carries (the theory paper is the rest), for grade
     * targets. Approximate until a person checks it against WAEC's mark allocation; a subject may override it.
     */
    objectiveShare: z.number().min(0.1).max(0.9),
    subjects: z.array(ssceExamSubjectSchema).min(1),
  })
  .superRefine((exam, ctx) => {
    const mins = exam.grades.map((g) => g.min);
    if (mins.some((m, i) => i > 0 && m >= mins[i - 1])) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Grades must run from highest to lowest", path: ["grades"] });
    if (mins[mins.length - 1] !== 0) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "The lowest grade must start at 0", path: ["grades"] });
    if (!exam.grades.some((g) => g.grade === exam.creditGrade)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "creditGrade must be one of the grades", path: ["creditGrade"] });
  });

const ssceSyllabus = examSyllabusSchemas(SSCE_LINE_ID);
export const ssceSyllabusSchema = ssceSyllabus.syllabus;

export type SsceExam = z.infer<typeof ssceExamSchema>;
export type SsceExamSubject = z.infer<typeof ssceExamSubjectSchema>;
export type SsceSyllabus = z.infer<typeof ssceSyllabusSchema>;
export type SsceSyllabusLine = z.infer<typeof ssceSyllabus.line>;
