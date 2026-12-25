import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import path from "node:path";
import {
  lessonSchema,
  passageFileSchema,
  programmeSchema,
  questionFileSchema,
  subjectSchema,
  type EducationLevel,
  type Lesson,
  type Passage,
  type Programme,
  type Question,
  type Subject,
  type Subtopic,
  type Topic,
} from "./schema";
import { listDocs, openContentDb, type DocRow } from "./db";
import { revisionCardSchema, type RevisionCard } from "./revision-schema";
import { preparedSkillFileSchema, type PreparedSkill } from "./skills-schema";
import { misconceptionFileSchema, type Misconception } from "./misconception-schema";
import { workedExampleFileSchema, type WorkedExample } from "./examples-schema";
import { paperQuestionFileSchema, type PaperQuestion } from "./paper-question-schema";
import type { Lab } from "./lab-schema";
import { loadLabs } from "./labs-load";
import type { Construction } from "./construction-schema";
import { loadConstructions } from "./constructions-load";
import type { Challenge } from "./challenge-schema";
import { loadChallenges } from "./challenges-load";

export const CONTENT_ROOT = path.join(process.cwd(), "content");
const SUBJECTS_DIR = path.join(CONTENT_ROOT, "subjects");
const PROGRAMMES_DIR = path.join(CONTENT_ROOT, "programmes");

export interface ContentIndex {
  subjects: Subject[];
  subjectById: Map<string, Subject>;
  topicById: Map<string, { topic: Topic; subject: Subject }>;
  subtopicById: Map<string, { subtopic: Subtopic; topic: Topic; subject: Subject }>;
  lessonBySubtopicId: Map<string, Lesson>;
  questionsBySubtopicId: Map<string, Question[]>;
  questionById: Map<string, Question>;
  passageById: Map<string, Passage>;
  revisionByTopicId: Map<string, RevisionCard>;
  /** Worked examples (`<subtopic>.examples.json`), in file order per subtopic, and by example id. */
  examplesBySubtopicId: Map<string, WorkedExample[]>;
  workedExampleById: Map<string, WorkedExample>;
  /** Written exam questions with parts and marks (`<subtopic>.papers.json`). */
  paperQuestionsBySubtopicId: Map<string, PaperQuestion[]>;
  paperQuestionById: Map<string, PaperQuestion>;
  /** Prepared skill outputs, keyed by `{subtopicId}.{skillId}`. */
  preparedSkillById: Map<string, PreparedSkill>;
  /** Misconception catalogue (`<subject>/misconceptions.json`), by id, subject id and subtopic id. */
  misconceptionById: Map<string, Misconception>;
  misconceptionsBySubjectId: Map<string, Misconception[]>;
  misconceptionsBySubtopicId: Map<string, Misconception[]>;
  programmes: Programme[];
  programmeBySlug: Map<string, Programme>;
  /** Virtual practical experiments (`content/labs/<subject>/<lab>.json`), by id and by subject id, in file order. */
  labById: Map<string, Lab>;
  labsBySubjectId: Map<string, Lab[]>;
  /** Ruler-and-compasses tasks (`content/constructions/<subject>/<slug>.json`), by id, in teaching order. */
  constructionById: Map<string, Construction>;
  /** Real-world challenges (`content/challenges/<level>/<slug>.json`), by id, in file order per level. */
  challengeById: Map<string, Challenge>;
  errors: ContentError[];
}

export interface ContentError {
  file: string;
  message: string;
}

const HELD = Symbol.for("mindspark.content.index");
/**
 * Next bundles pages, actions and routes apart, each with its own copy of this module: kept in a variable, the index would be
 * read from disk and held in memory once for each. In production they share one.
 */
const store: { index: ContentIndex | null; at: number } =
  process.env.NODE_ENV === "production" ? ((globalThis as { [HELD]?: { index: ContentIndex | null; at: number } })[HELD] ??= { index: null, at: 0 }) : { index: null, at: 0 };
/** In development the index is reused briefly: short, so an author sees a change at once. The browser journeys never edit content and set it to an hour: reading it all again fills the server's memory. */
export const DEV_CACHE_MS = Number(process.env.CONTENT_DEV_CACHE_MS) || 2_000;

function listDirs(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((entry) => statSync(path.join(dir, entry)).isDirectory());
}

function listFiles(dir: string, suffix: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((entry) => entry.endsWith(suffix))
    .map((entry) => path.join(dir, entry));
}

function relative(file: string): string {
  return path.relative(CONTENT_ROOT, file);
}

/**
 * Reads every subject package from disk and builds the lookup index.
 * Invalid files are collected as errors rather than thrown so that one bad
 * file from a content agent cannot take the whole app down in development.
 */
export function buildContentIndex(): ContentIndex {
  const index: ContentIndex = {
    subjects: [],
    subjectById: new Map(),
    topicById: new Map(),
    subtopicById: new Map(),
    lessonBySubtopicId: new Map(),
    questionsBySubtopicId: new Map(),
    questionById: new Map(),
    passageById: new Map(),
    revisionByTopicId: new Map(),
    examplesBySubtopicId: new Map(),
    workedExampleById: new Map(),
    paperQuestionsBySubtopicId: new Map(),
    paperQuestionById: new Map(),
    preparedSkillById: new Map(),
    misconceptionById: new Map(),
    misconceptionsBySubjectId: new Map(),
    misconceptionsBySubtopicId: new Map(),
    programmes: [],
    programmeBySlug: new Map(),
    labById: new Map(),
    labsBySubjectId: new Map(),
    constructionById: new Map(),
    challengeById: new Map(),
    errors: [],
  };

  for (const file of listFiles(PROGRAMMES_DIR, ".json")) {
    const parsed = programmeSchema.safeParse(readJson(file, index));
    if (!parsed.success) {
      index.errors.push({ file: relative(file), message: formatZod(parsed.error) });
      continue;
    }
    index.programmes.push(parsed.data);
    index.programmeBySlug.set(parsed.data.slug, parsed.data);
  }

  for (const subjectDir of listDirs(SUBJECTS_DIR)) {
    const dir = path.join(SUBJECTS_DIR, subjectDir);
    const subjectFile = path.join(dir, "subject.json");

    if (!existsSync(subjectFile)) {
      index.errors.push({ file: relative(dir), message: "Missing subject.json" });
      continue;
    }

    const parsedSubject = subjectSchema.safeParse(readJson(subjectFile, index));
    if (!parsedSubject.success) {
      index.errors.push({ file: relative(subjectFile), message: formatZod(parsedSubject.error) });
      continue;
    }

    const subject = parsedSubject.data;
    registerSubject(index, subject);
    loadMisconceptions(index, subject, path.join(dir, "misconceptions.json"));

    const topicsDir = path.join(dir, "topics");
    for (const topicDir of listDirs(topicsDir)) {
      const tDir = path.join(topicsDir, topicDir);

      for (const file of listFiles(tDir, ".lesson.json")) {
        const parsed = lessonSchema.safeParse(readJson(file, index));
        if (!parsed.success) {
          index.errors.push({ file: relative(file), message: formatZod(parsed.error) });
          continue;
        }
        index.lessonBySubtopicId.set(parsed.data.subtopicId, parsed.data);
      }

      for (const file of listFiles(tDir, ".questions.json")) {
        const parsed = questionFileSchema.safeParse(readJson(file, index));
        if (!parsed.success) {
          index.errors.push({ file: relative(file), message: formatZod(parsed.error) });
          continue;
        }
        const existing = index.questionsBySubtopicId.get(parsed.data.subtopicId) ?? [];
        const merged = [...existing, ...parsed.data.questions];
        index.questionsBySubtopicId.set(parsed.data.subtopicId, merged);
        for (const question of parsed.data.questions) {
          index.questionById.set(question.id, question);
        }
      }

      for (const file of listFiles(tDir, ".passages.json")) {
        const parsed = passageFileSchema.safeParse(readJson(file, index));
        if (!parsed.success) {
          index.errors.push({ file: relative(file), message: formatZod(parsed.error) });
          continue;
        }
        for (const passage of parsed.data.passages) index.passageById.set(passage.id, passage);
      }

      for (const file of listFiles(tDir, ".revision.json")) {
        const parsed = revisionCardSchema.safeParse(readJson(file, index));
        if (!parsed.success) {
          index.errors.push({ file: relative(file), message: formatZod(parsed.error) });
          continue;
        }
        index.revisionByTopicId.set(parsed.data.topicId, parsed.data);
      }

      for (const file of listFiles(tDir, ".examples.json")) loadWorkedExamples(index, file);
      for (const file of listFiles(tDir, ".papers.json")) loadPaperQuestions(index, file);

      loadPreparedSkills(index, path.join(tDir, "skills"));
    }
  }

  loadFromDatabase(index);

  const labs = loadLabs(CONTENT_ROOT);
  index.errors.push(...labs.errors);
  for (const lab of labs.labs) {
    index.labById.set(lab.id, lab);
    index.labsBySubjectId.set(lab.subjectId, [...(index.labsBySubjectId.get(lab.subjectId) ?? []), lab]);
  }

  const constructions = loadConstructions(CONTENT_ROOT);
  index.errors.push(...constructions.errors);
  for (const task of constructions.constructions) index.constructionById.set(task.id, task);

  const challenges = loadChallenges(CONTENT_ROOT);
  index.errors.push(...challenges.errors);
  for (const challenge of challenges.challenges) index.challengeById.set(challenge.id, challenge);

  index.subjects.sort((a, b) => a.name.localeCompare(b.name));
  return index;
}

/** Optional per-subject catalogue. Other files beside subject.json (e.g. `*.review.json` sidecars) are not loaded. */
function loadMisconceptions(index: ContentIndex, subject: Subject, file: string): void {
  if (!existsSync(file)) return;
  const parsed = misconceptionFileSchema.safeParse(readJson(file, index));
  if (!parsed.success) {
    index.errors.push({ file: relative(file), message: formatZod(parsed.error) });
    return;
  }
  if (parsed.data.subjectId !== subject.id) {
    index.errors.push({ file: relative(file), message: `subjectId must be ${subject.id}` });
    return;
  }
  index.misconceptionsBySubjectId.set(subject.id, parsed.data.misconceptions);
  for (const misconception of parsed.data.misconceptions) {
    index.misconceptionById.set(misconception.id, misconception);
    for (const subtopicId of misconception.subtopicIds) {
      const list = index.misconceptionsBySubtopicId.get(subtopicId) ?? [];
      list.push(misconception);
      index.misconceptionsBySubtopicId.set(subtopicId, list);
    }
  }
}

/** `<subtopic-slug>.examples.json`, beside the lesson: the name must agree with the subtopic id inside. */
function loadWorkedExamples(index: ContentIndex, file: string): void {
  const parsed = workedExampleFileSchema.safeParse(readJson(file, index));
  if (!parsed.success) {
    index.errors.push({ file: relative(file), message: formatZod(parsed.error) });
    return;
  }
  const expected = `${idSlug(parsed.data.subtopicId)}.examples.json`;
  if (path.basename(file) !== expected) {
    index.errors.push({ file: relative(file), message: `File name must be ${expected}` });
    return;
  }
  index.examplesBySubtopicId.set(parsed.data.subtopicId, parsed.data.examples);
  for (const example of parsed.data.examples) index.workedExampleById.set(example.id, example);
}

/** `<subtopic-slug>.papers.json`, beside the lesson. */
function loadPaperQuestions(index: ContentIndex, file: string): void {
  const parsed = paperQuestionFileSchema.safeParse(readJson(file, index));
  if (!parsed.success) {
    index.errors.push({ file: relative(file), message: formatZod(parsed.error) });
    return;
  }
  const { subtopicId, questions } = parsed.data;
  if (path.basename(file) !== `${idSlug(subtopicId)}.papers.json` || questions.some((q) => q.subtopicId !== subtopicId)) {
    index.errors.push({ file: relative(file), message: `File name and every question must agree with ${subtopicId}` });
    return;
  }
  index.paperQuestionsBySubtopicId.set(subtopicId, questions);
  for (const question of questions) index.paperQuestionById.set(question.id, question);
}

/** `skills/<subtopic-slug>.<skill-id>.json`: the name must agree with the ids inside. */
function loadPreparedSkills(index: ContentIndex, dir: string): void {
  for (const file of listFiles(dir, ".json")) {
    const parsed = preparedSkillFileSchema.safeParse(readJson(file, index));
    if (!parsed.success) {
      index.errors.push({ file: relative(file), message: formatZod(parsed.error) });
      continue;
    }
    const expected = `${idSlug(parsed.data.subtopicId)}.${parsed.data.skill}.json`;
    if (path.basename(file) !== expected) {
      index.errors.push({ file: relative(file), message: `File name must be ${expected}` });
      continue;
    }
    index.preparedSkillById.set(parsed.data.id, parsed.data);
  }
}

/** The database review_status is authoritative: human_verified rows are shown as verified (no draft label). */
function applyHumanVerified(doc: unknown): void {
  const mark = (node: unknown) => {
    const provenance = (node as { provenance?: { verified: boolean } } | null)?.provenance;
    if (provenance) provenance.verified = true;
  };
  mark(doc);
  const questions = (doc as { questions?: unknown[] } | null)?.questions;
  if (Array.isArray(questions)) questions.forEach(mark);
}

function registerSubject(index: ContentIndex, subject: Subject): void {
  index.subjects.push(subject);
  index.subjectById.set(subject.id, subject);
  for (const topic of subject.topics) {
    index.topicById.set(topic.id, { topic, subject });
    for (const subtopic of topic.subtopics) {
      index.subtopicById.set(subtopic.id, { subtopic, topic, subject });
    }
  }
}

/**
 * Merges undergraduate content from the local SQLite database, if one exists.
 * Repo JSON wins on ID collisions so secondary content can never be shadowed.
 * Every row is re-validated against the same Zod schemas as disk content.
 */
function loadFromDatabase(index: ContentIndex): void {
  let db;
  try {
    db = openContentDb();
  } catch (error) {
    index.errors.push({ file: "content.db", message: `Cannot open content database: ${(error as Error).message}` });
    return;
  }
  if (!db) return;

  try {
    const parse = <T>(row: DocRow, schema: { safeParse(v: unknown): { success: true; data: T } | { success: false; error: { issues: Array<{ path: (string | number)[]; message: string }> } } }): T | null => {
      let raw: unknown;
      try {
        raw = JSON.parse(row.json);
      } catch (error) {
        index.errors.push({ file: `db:${row.kind}:${row.id}`, message: `Invalid JSON: ${(error as Error).message}` });
        return null;
      }
      const result = schema.safeParse(raw);
      if (!result.success) {
        index.errors.push({ file: `db:${row.kind}:${row.id}`, message: formatZod(result.error) });
        return null;
      }
      if (row.reviewStatus === "human_verified") applyHumanVerified(result.data);
      return result.data;
    };

    for (const row of listDocs(db, "programme")) {
      const programme = parse<Programme>(row, programmeSchema);
      if (programme && !index.programmeBySlug.has(programme.slug)) {
        index.programmes.push(programme);
        index.programmeBySlug.set(programme.slug, programme);
      }
    }
    for (const row of listDocs(db, "subject")) {
      const subject = parse<Subject>(row, subjectSchema);
      if (subject && !index.subjectById.has(subject.id)) registerSubject(index, subject);
    }
    for (const row of listDocs(db, "lesson")) {
      const lesson = parse<Lesson>(row, lessonSchema);
      if (lesson && !index.lessonBySubtopicId.has(lesson.subtopicId)) index.lessonBySubtopicId.set(lesson.subtopicId, lesson);
    }
    for (const row of listDocs(db, "questions")) {
      const file = parse<{ subtopicId: string; questions: Question[] }>(row, questionFileSchema);
      if (!file) continue;
      const existing = index.questionsBySubtopicId.get(file.subtopicId) ?? [];
      index.questionsBySubtopicId.set(file.subtopicId, [...existing, ...file.questions]);
      for (const q of file.questions) index.questionById.set(q.id, q);
    }
  } finally {
    db.close();
  }
}

function readJson(file: string, index: ContentIndex): unknown {
  try {
    return JSON.parse(readFileSync(file, "utf-8"));
  } catch (error) {
    index.errors.push({ file: relative(file), message: `Invalid JSON: ${(error as Error).message}` });
    return null;
  }
}

function formatZod(error: { issues: Array<{ path: (string | number)[]; message: string }> }): string {
  return error.issues.map((i) => `${i.path.join(".") || "root"}: ${i.message}`).join("; ");
}

export function getContentIndex(): ContentIndex {
  if (store.index) {
    if (process.env.NODE_ENV !== "development") return store.index;
    if (Date.now() - store.at < DEV_CACHE_MS) return store.index;
  }
  store.index = buildContentIndex();
  store.at = Date.now();
  return store.index;
}

export function clearContentCache(): void {
  store.index = null;
  store.at = 0;
}

/* ------------------------------------------------------------------ queries */

export function getSubjects(level?: EducationLevel): Subject[] {
  const { subjects } = getContentIndex();
  return level ? subjects.filter((s) => s.level === level) : subjects;
}

export function getSubject(id: string): Subject | null {
  return getContentIndex().subjectById.get(id) ?? null;
}

export function getTopic(id: string): { topic: Topic; subject: Subject } | null {
  return getContentIndex().topicById.get(id) ?? null;
}

export function getSubtopic(id: string): { subtopic: Subtopic; topic: Topic; subject: Subject } | null {
  return getContentIndex().subtopicById.get(id) ?? null;
}

export function getLesson(subtopicId: string): Lesson | null {
  return getContentIndex().lessonBySubtopicId.get(subtopicId) ?? null;
}

export function getQuestions(subtopicId: string): Question[] {
  return getContentIndex().questionsBySubtopicId.get(subtopicId) ?? [];
}

export function getQuestionsForTopic(topicId: string): Question[] {
  const entry = getTopic(topicId);
  if (!entry) return [];
  return entry.topic.subtopics.flatMap((s) => getQuestions(s.id));
}

export function getQuestionsForSubject(subjectId: string): Question[] {
  const subject = getSubject(subjectId);
  if (!subject) return [];
  return subject.topics.flatMap((t) => t.subtopics.flatMap((s) => getQuestions(s.id)));
}

export function getQuestionById(id: string): Question | null {
  return getContentIndex().questionById.get(id) ?? null;
}

export function getRevisionCard(topicId: string): RevisionCard | null {
  return getContentIndex().revisionByTopicId.get(topicId) ?? null;
}

export function getWorkedExamples(subtopicId: string): WorkedExample[] {
  return getContentIndex().examplesBySubtopicId.get(subtopicId) ?? [];
}

export function getWorkedExample(id: string): WorkedExample | null {
  return getContentIndex().workedExampleById.get(id) ?? null;
}

export function getPreparedSkill(subtopicId: string, skillId: string): PreparedSkill | null {
  return getContentIndex().preparedSkillById.get(`${subtopicId}.${skillId}`) ?? null;
}

/** Skill ids with a prepared output for this subtopic. */
export function preparedSkillIdsFor(subtopicId: string): string[] {
  const ids: string[] = [];
  for (const prepared of getContentIndex().preparedSkillById.values()) {
    if (prepared.subtopicId === subtopicId) ids.push(prepared.skill);
  }
  return ids;
}

export function getMisconception(id: string): Misconception | null {
  return getContentIndex().misconceptionById.get(id) ?? null;
}

export function getMisconceptionsForSubject(subjectId: string): Misconception[] {
  return getContentIndex().misconceptionsBySubjectId.get(subjectId) ?? [];
}

export function getMisconceptionsForSubtopic(subtopicId: string): Misconception[] {
  return getContentIndex().misconceptionsBySubtopicId.get(subtopicId) ?? [];
}

export function getPassage(id: string): Passage | null {
  return getContentIndex().passageById.get(id) ?? null;
}

/** Resolves a URL slug (last ID segment) to a full entity within its parent scope. */
export function resolveSubjectSlug(slug: string, level?: EducationLevel): Subject | null {
  return getSubjects(level).find((s) => idSlug(s.id) === slug) ?? null;
}

export function resolveTopicSlug(subject: Subject, slug: string): Topic | null {
  return subject.topics.find((t) => idSlug(t.id) === slug) ?? null;
}

export function resolveSubtopicSlug(topic: Topic, slug: string): Subtopic | null {
  return topic.subtopics.find((s) => idSlug(s.id) === slug) ?? null;
}

export function idSlug(id: string): string {
  return id.split(".").pop() ?? id;
}

export function getProgrammes(): Programme[] {
  return getContentIndex().programmes;
}

export function getProgramme(slug: string): Programme | null {
  return getContentIndex().programmeBySlug.get(slug) ?? null;
}

/** Undergraduate courses (subjects) belonging to a programme, optionally narrowed to a year and/or semester. */
export function getCoursesForProgramme(
  slug: string,
  opts: { classLevel?: string; semester?: 1 | 2 } = {},
): Subject[] {
  return getSubjects("undergraduate").filter((subject) => {
    if (!subject.programmes?.includes(slug)) return false;
    if (opts.classLevel && !subject.classLevels.includes(opts.classLevel as Subject["classLevels"][number])) return false;
    if (opts.semester && subject.semester !== opts.semester) return false;
    return true;
  });
}

/* ------------------------------------------------------------------ summary */

export interface SubjectStats {
  topicCount: number;
  subtopicCount: number;
  lessonCount: number;
  questionCount: number;
}

export function getSubjectStats(subject: Subject): SubjectStats {
  const subtopics = subject.topics.flatMap((t) => t.subtopics);
  return {
    topicCount: subject.topics.length,
    subtopicCount: subtopics.length,
    lessonCount: subtopics.filter((s) => getLesson(s.id)).length,
    questionCount: subtopics.reduce((sum, s) => sum + getQuestions(s.id).length, 0),
  };
}
