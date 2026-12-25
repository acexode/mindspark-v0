import { existsSync } from "node:fs";
import path from "node:path";
import { igcseExamSchema, igcseSyllabusSchema, type IgcseExam, type IgcseSubject, type IgcseSyllabus } from "./igcse-schema";
import { latexError, proseLatexIssues } from "./latex-check";
import { CONTENT_ROOT, DEV_CACHE_MS, type ContentIndex } from "./loader";
import { keyIsMarkedRight } from "@/lib/domain/igcse/marking";
import type { PaperPart, PaperQuestion } from "./paper-question-schema";
import { loadExamFile } from "./utme";

const DIR = path.join(CONTENT_ROOT, "exams", "igcse");

export interface IgcseContent {
  exam: IgcseExam | null;
  syllabi: Map<string, IgcseSyllabus>;
  errors: Array<{ file: string; message: string }>;
}

let cached: IgcseContent | null = null;
let cachedAt = 0;

export function buildIgcseContent(): IgcseContent {
  const errors: IgcseContent["errors"] = [];
  const exam = loadExamFile(path.join(DIR, "exam.json"), igcseExamSchema, errors);
  const syllabi = new Map<string, IgcseSyllabus>();
  for (const subject of exam?.subjects ?? []) {
    const syllabus = loadExamFile(path.join(DIR, "syllabus", `${subject.syllabus}.json`), igcseSyllabusSchema, errors);
    if (syllabus) syllabi.set(subject.subjectId, syllabus);
  }
  return { exam, syllabi, errors };
}

export function getIgcseContent(): IgcseContent {
  if (cached && (process.env.NODE_ENV !== "development" || Date.now() - cachedAt < DEV_CACHE_MS)) return cached;
  cached = buildIgcseContent();
  cachedAt = Date.now();
  return cached;
}

export const igcseSubjects = (content = getIgcseContent()): IgcseSubject[] => (content.exam?.subjects ?? []).filter((s) => content.syllabi.has(s.subjectId));

/** "Mathematics (Extended) is ready now." from what is published, so sign-up never promises more. Null when nothing is. */
export function igcseReadyWords(content = getIgcseContent()): string | null {
  const names = igcseSubjects(content).map((s) => `${s.displayName} (${s.tier})`);
  if (names.length === 0) return null;
  return `${new Intl.ListFormat("en", { type: "conjunction" }).format(names)} ${names.length === 1 ? "is" : "are"} ready now.`;
}

/** Checks that need more than one file: ids that exist, figures on disk and maths that renders. Called from validateContent. */
export function validateIgcse(index: ContentIndex): Array<{ scope: string; message: string }> {
  const content = buildIgcseContent();
  const issues = content.errors.map((e) => ({ scope: e.file, message: e.message }));
  const codes = new Set<string>();
  for (const syllabus of content.syllabi.values()) {
    const covered = new Set<string>();
    for (const line of syllabus.sections.flatMap((s) => s.lines)) {
      codes.add(line.code);
      for (const id of line.subtopicIds) {
        covered.add(id);
        if (!index.subtopicById.has(id)) issues.push({ scope: line.id, message: `Names a lesson that does not exist: ${id}` });
      }
    }
    for (const subtopic of index.subjectById.get(syllabus.subjectId)?.topics.flatMap((t) => t.subtopics) ?? []) {
      if (!covered.has(subtopic.id)) issues.push({ scope: subtopic.id, message: "Is under no section of the IGCSE syllabus" });
    }
  }
  for (const question of index.paperQuestionById.values()) for (const message of paperQuestionIssues(question, index, codes)) issues.push({ scope: question.id, message });
  return issues;
}

function partIssues(part: PaperPart, codes: ReadonlySet<string>): string[] {
  const where = part.label ? `(${part.label})` : "the question";
  const { answer } = part;
  const prose = [part.prompt, ...part.working.map((s) => s.text), ...(answer.kind === "choice" ? answer.options : []), ...(answer.kind === "written" ? [answer.model] : [])];
  return [
    ...prose.flatMap((text) => proseLatexIssues(where, text)),
    ...part.working.flatMap((s) => (s.latex ? [latexError(s.latex)].filter((e) => e !== null).map((e) => `${where}: working does not render: ${e}`) : [])),
    ...(keyIsMarkedRight(answer) ? [] : [`${where}: the answer as written here would not be marked right, so its form is not finished (a surd not simplified, a fraction not cancelled)`]),
    ...part.tests.filter((code) => codes.size > 0 && !codes.has(code)).map((code) => `${where}: no such syllabus section ${code}`),
  ];
}

function paperQuestionIssues(question: PaperQuestion, index: ContentIndex, codes: ReadonlySet<string>): string[] {
  const objectives = new Set(index.subtopicById.get(question.subtopicId)?.subtopic.objectives.map((o) => o.id));
  const figures = [question.media, ...question.parts.map((p) => p.media)].filter((m) => m !== undefined);
  return [
    ...(index.subtopicById.has(question.subtopicId) ? [] : ["Its subtopic does not exist"]),
    ...question.objectiveIds.filter((id) => !objectives.has(id)).map((id) => `No such objective ${id}`),
    ...proseLatexIssues("stem", question.stem),
    ...question.parts.flatMap((part) => partIssues(part, codes)),
    ...figures.filter((m) => !existsSync(path.join(process.cwd(), "public", m.src))).map((m) => `Figure missing: ${m.src}`),
  ];
}
