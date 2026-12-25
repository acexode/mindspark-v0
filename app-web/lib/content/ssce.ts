import path from "node:path";
import { CONTENT_ROOT, DEV_CACHE_MS, type ContentIndex } from "./loader";
import { ssceExamSchema, ssceSyllabusSchema, type SsceExam, type SsceExamSubject, type SsceSyllabus, type SsceSyllabusLine } from "./ssce-schema";
import { loadExamFile } from "./utme";

const SSCE_DIR = path.join(CONTENT_ROOT, "exams", "ssce");

export interface SsceContent {
  exam: SsceExam | null;
  /** Keyed by subject id. A subject is offered only once its syllabus mapping exists. */
  syllabi: Map<string, SsceSyllabus>;
  lineById: Map<string, { line: SsceSyllabusLine; subjectId: string; sectionName: string }>;
  /** A subtopic can sit under more than one line; the first one wins for reporting. */
  lineBySubtopicId: Map<string, string>;
  errors: Array<{ file: string; message: string }>;
}

let cached: SsceContent | null = null;
let cachedAt = 0;

export function buildSsceContent(): SsceContent {
  const errors: SsceContent["errors"] = [];
  const exam = loadExamFile(path.join(SSCE_DIR, "exam.json"), ssceExamSchema, errors);
  const syllabi = new Map<string, SsceSyllabus>();
  const lineById: SsceContent["lineById"] = new Map();
  const lineBySubtopicId = new Map<string, string>();

  for (const subject of exam?.subjects ?? []) {
    const file = `exams/ssce/syllabus/${subject.syllabus}.json`;
    const syllabus = loadExamFile(path.join(SSCE_DIR, "syllabus", `${subject.syllabus}.json`), ssceSyllabusSchema, errors);
    if (!syllabus) continue;
    if (syllabus.subjectId !== subject.subjectId) {
      errors.push({ file, message: `subjectId ${syllabus.subjectId} does not match exam.json (${subject.subjectId})` });
      continue;
    }
    syllabi.set(subject.subjectId, syllabus);
    for (const section of syllabus.sections) {
      for (const line of section.lines) {
        if (lineById.has(line.id)) errors.push({ file, message: `Duplicate line id ${line.id}` });
        lineById.set(line.id, { line, subjectId: subject.subjectId, sectionName: section.name });
        for (const id of line.subtopicIds) if (!lineBySubtopicId.has(id)) lineBySubtopicId.set(id, line.id);
      }
    }
  }
  return { exam, syllabi, lineById, lineBySubtopicId, errors };
}

export function getSsceContent(): SsceContent {
  if (cached && (process.env.NODE_ENV !== "development" || Date.now() - cachedAt < DEV_CACHE_MS)) return cached;
  cached = buildSsceContent();
  cachedAt = Date.now();
  return cached;
}

/** Subjects offered today: in exam.json and with a syllabus mapping. */
export function readySsceSubjects(content = getSsceContent()): SsceExamSubject[] {
  return (content.exam?.subjects ?? []).filter((s) => content.syllabi.has(s.subjectId));
}

export function ssceSubject(subjectId: string, content = getSsceContent()): SsceExamSubject | null {
  return content.exam?.subjects.find((s) => s.subjectId === subjectId) ?? null;
}

/** Cross-references between SSCE files and the subject content. Called from validateContent. */
export function validateSsce(index: ContentIndex): Array<{ scope: string; message: string }> {
  const content = buildSsceContent();
  const issues = content.errors.map((e) => ({ scope: e.file, message: e.message }));
  if (!content.exam) return issues;

  for (const subject of content.exam.subjects) {
    const scope = `exams/ssce exam.json ${subject.subjectId}`;
    if (!index.subjectById.has(subject.subjectId)) issues.push({ scope, message: "Names a subject that does not exist" });
    if (!content.syllabi.has(subject.subjectId) && !content.errors.some((e) => e.file.includes(subject.syllabus))) {
      issues.push({ scope, message: `Syllabus file syllabus/${subject.syllabus}.json is missing` });
    }
  }

  for (const syllabus of content.syllabi.values()) {
    const prefix = `ssce.${syllabus.subjectId.split(".").pop()}.`;
    for (const section of syllabus.sections) {
      for (const line of section.lines) {
        if (!line.id.startsWith(prefix)) issues.push({ scope: line.id, message: `Line ids in this file must start with ${prefix}` });
        for (const id of line.subtopicIds) {
          const subtopic = index.subtopicById.get(id);
          if (!subtopic) issues.push({ scope: line.id, message: `Unknown subtopic: ${id}` });
          else if (subtopic.subject.id !== syllabus.subjectId) issues.push({ scope: line.id, message: `${id} belongs to another subject` });
        }
      }
    }
  }
  return issues;
}
