import { z } from "zod";
import { ID_PATTERNS } from "./schema";

/** Contracts for content/exams/igcse/: each subject's papers, rules and formula list, and its syllabus sections. */
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

const paperSchema = z.object({
  id: slug,
  name: z.string().min(2),
  calculator: z.boolean(),
  minutes: z.number().int().positive(),
  marks: z.number().int().positive(),
  /** Its part of the whole result, 0 to 1. */
  share: z.number().min(0).max(1),
  note: z.string().min(10),
  /** Rules of this paper alone, after the ones every paper shares: what to do with a calculator, on the paper that allows one. */
  rules: z.array(z.string().min(10)).default([]),
});

export const igcseExamSchema = z.object({
  id: z.literal("igcse"),
  name: z.string().min(2),
  board: z.literal("Cambridge"),
  subjects: z
    .array(
      z.object({
        subjectId: z.string().regex(ID_PATTERNS.subject),
        displayName: z.string().min(2),
        /** Cambridge's own number for the subject: "0580". */
        code: z.string().regex(/^\d{4}$/),
        tier: z.string().min(2),
        grades: z.string().min(2),
        syllabus: slug,
        papers: z.array(paperSchema).min(1),
        rules: z.array(z.string().min(10)).min(1),
        /** The list printed on page 2 of the papers. */
        formulas: z.array(z.object({ name: z.string().min(3), latex: z.string().min(3) })),
        gradeNote: z.string().min(10),
      }),
    )
    .min(1),
});

export const igcseSyllabusSchema = z.object({
  subjectId: z.string().regex(ID_PATTERNS.subject),
  name: z.string().min(2),
  source: z.object({ title: z.string(), url: z.string().url() }),
  sections: z
    .array(
      z.object({
        id: slug,
        name: z.string().min(2),
        /** About how many of a paper's 100 marks come from it when we build one. Our own choice: Cambridge publishes none. */
        weight: z.number().positive(),
        lines: z.array(z.object({ id: z.string().regex(/^igcse\.[a-z0-9-]+\.e\d-\d{1,2}$/), code: z.string().regex(/^E\d\.\d{1,2}$/), title: z.string().min(2), subtopicIds: z.array(z.string().regex(ID_PATTERNS.subtopic)).min(1), pastPaperCount: z.number().int().min(0) })).min(1),
      }),
    )
    .min(1),
});

export type IgcseExam = z.infer<typeof igcseExamSchema>;
export type IgcseSubject = IgcseExam["subjects"][number];
export type IgcsePaper = IgcseSubject["papers"][number];
export type IgcseSyllabus = z.infer<typeof igcseSyllabusSchema>;
