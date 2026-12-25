import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { CONTENT_ROOT, DEV_CACHE_MS, type ContentIndex } from "./loader";
import {
  utmeCombinationsSchema,
  utmeExamSchema,
  utmeNovelSchema,
  utmeSyllabusSchema,
  type UtmeCombinations,
  type UtmeNovel,
  type UtmeExam,
  type UtmeExamSubject,
  type UtmeSyllabus,
  type UtmeSyllabusLine,
} from "./utme-schema";

const UTME_DIR = path.join(CONTENT_ROOT, "exams", "utme");

export interface UtmeContent {
  exam: UtmeExam | null;
  combinations: UtmeCombinations | null;
  /** Keyed by subject id. A subject is offered for the UTME only once its syllabus mapping exists. */
  syllabi: Map<string, UtmeSyllabus>;
  lineById: Map<string, { line: UtmeSyllabusLine; subjectId: string; sectionName: string }>;
  /** A subtopic can sit under more than one syllabus line; the first one wins for reporting. */
  lineBySubtopicId: Map<string, string>;
  /** The coming exam's set novel, if exam.json names one and its pack exists. */
  novel: UtmeNovel | null;
  errors: Array<{ file: string; message: string }>;
}

let cached: UtmeContent | null = null;
let cachedAt = 0;

export function loadExamFile<T>(file: string, schema: { safeParse(v: unknown): { success: true; data: T } | { success: false; error: { issues: Array<{ path: (string | number)[]; message: string }> } } }, errors: UtmeContent["errors"]): T | null {
  const rel = path.relative(CONTENT_ROOT, file);
  if (!existsSync(file)) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(file, "utf-8"));
  } catch (error) {
    errors.push({ file: rel, message: `Invalid JSON: ${(error as Error).message}` });
    return null;
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    errors.push({ file: rel, message: parsed.error.issues.map((i) => `${i.path.join(".") || "root"}: ${i.message}`).join("; ") });
    return null;
  }
  return parsed.data;
}

export function buildUtmeContent(): UtmeContent {
  const errors: UtmeContent["errors"] = [];
  const exam = loadExamFile(path.join(UTME_DIR, "exam.json"), utmeExamSchema, errors);
  const combinations = loadExamFile(path.join(UTME_DIR, "combinations.json"), utmeCombinationsSchema, errors);
  const syllabi = new Map<string, UtmeSyllabus>();
  const lineById: UtmeContent["lineById"] = new Map();
  const lineBySubtopicId = new Map<string, string>();

  for (const subject of exam?.subjects ?? []) {
    const syllabus = loadExamFile(path.join(UTME_DIR, "syllabus", `${subject.syllabus}.json`), utmeSyllabusSchema, errors);
    if (!syllabus) continue;
    if (syllabus.subjectId !== subject.subjectId) {
      errors.push({ file: `exams/utme/syllabus/${subject.syllabus}.json`, message: `subjectId ${syllabus.subjectId} does not match exam.json (${subject.subjectId})` });
      continue;
    }
    syllabi.set(subject.subjectId, syllabus);
    for (const section of syllabus.sections) {
      for (const line of section.lines) {
        if (lineById.has(line.id)) errors.push({ file: `exams/utme/syllabus/${subject.syllabus}.json`, message: `Duplicate line id ${line.id}` });
        lineById.set(line.id, { line, subjectId: subject.subjectId, sectionName: section.name });
        for (const id of line.subtopicIds) if (!lineBySubtopicId.has(id)) lineBySubtopicId.set(id, line.id);
      }
    }
  }

  const novel = exam?.setNovel ? loadExamFile(path.join(UTME_DIR, "novels", `${exam.setNovel}.json`), utmeNovelSchema, errors) : null;
  if (exam?.setNovel && !novel && !errors.some((e) => e.file.includes("novels"))) {
    errors.push({ file: "exams/utme/exam.json", message: `Set novel pack novels/${exam.setNovel}.json is missing` });
  }
  if (novel) lineBySubtopicId.set(novel.questionSubtopicId, novel.lineId);

  return { exam, combinations, syllabi, lineById, lineBySubtopicId, novel, errors };
}

export function getUtmeContent(): UtmeContent {
  if (cached && (process.env.NODE_ENV !== "development" || Date.now() - cachedAt < DEV_CACHE_MS)) return cached;
  cached = buildUtmeContent();
  cachedAt = Date.now();
  return cached;
}

/** Subjects a student can pick today: in exam.json and with a syllabus mapping. */
export function readyUtmeSubjects(content = getUtmeContent()): UtmeExamSubject[] {
  return (content.exam?.subjects ?? []).filter((s) => content.syllabi.has(s.subjectId));
}

export function utmeSubject(subjectId: string, content = getUtmeContent()): UtmeExamSubject | null {
  return content.exam?.subjects.find((s) => s.subjectId === subjectId) ?? null;
}

/** Cross-references between UTME files and the subject content. Called from validateContent. */
export function validateUtme(index: ContentIndex): Array<{ scope: string; message: string }> {
  const content = buildUtmeContent();
  const issues = content.errors.map((e) => ({ scope: e.file, message: e.message }));
  if (!content.exam) return issues;

  for (const [subjectId, syllabus] of content.syllabi) {
    if (!index.subjectById.has(subjectId)) issues.push({ scope: subjectId, message: "UTME syllabus names a subject that does not exist" });
    for (const section of syllabus.sections) {
      for (const line of section.lines) {
        for (const id of line.subtopicIds) {
          if (!index.subtopicById.has(id)) issues.push({ scope: line.id, message: `Unknown subtopic: ${id}` });
        }
      }
    }
  }

  for (const subject of content.exam.subjects) {
    if (!content.syllabi.has(subject.subjectId)) continue;
    for (const part of subject.parts ?? []) {
      for (const id of part.lineIds) {
        if (!content.lineById.has(id)) issues.push({ scope: `exam.json ${subject.subjectId}`, message: `Part ${part.id} names unknown line ${id}` });
      }
    }
  }

  const novel = content.novel;
  if (novel) {
    const scope = `novels/${novel.id}.json`;
    if (!content.lineById.has(novel.lineId)) issues.push({ scope, message: `Unknown syllabus line ${novel.lineId}` });
    if (!index.subtopicById.has(novel.questionSubtopicId)) issues.push({ scope, message: `Unknown subtopic ${novel.questionSubtopicId}` });
    const numbers = novel.chapters.map((c) => c.number);
    if (numbers.some((n, i) => n !== i + 1)) issues.push({ scope, message: "Chapters must be numbered 1, 2, 3… in order" });
    const inRange = (n: number) => n >= 1 && n <= numbers.length;
    for (const c of novel.characters) if (!c.chapters.every(inRange)) issues.push({ scope, message: `${c.name}: chapter out of range` });
    for (const chapter of novel.chapters) {
      for (const id of chapter.questionIds) {
        const q = index.questionById.get(id);
        if (!q) issues.push({ scope, message: `Chapter ${chapter.number}: unknown question ${id}` });
        else if (q.subtopicId !== novel.questionSubtopicId) issues.push({ scope, message: `Chapter ${chapter.number}: ${id} is not in ${novel.questionSubtopicId}` });
      }
    }
  }

  for (const course of content.combinations?.courses ?? []) {
    for (const id of course.subjectIds) {
      if (!content.exam.subjects.some((s) => s.subjectId === id)) {
        issues.push({ scope: `combinations.json ${course.id}`, message: `Subject ${id} is not in exam.json` });
      }
    }
  }
  return issues;
}
