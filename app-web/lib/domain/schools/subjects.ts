import { textProblem, tidy } from "@/lib/domain/classes/words";
import type { SchoolClass, SchoolSubject, Teaching } from "./types";

export const MAX_SUBJECTS = 60;
export const MAX_SUBJECT_NAME = 50;

/** One of Mindspark's subjects, and the class levels it has enough questions for. */
export interface OfferedSubject {
  subjectId: string;
  name: string;
  levels: string[];
}

export const subjectProblem = (name: string) => textProblem(name, "The subject's name", MAX_SUBJECT_NAME);

/** A key that never changes, even if the subject is renamed: "civic-education", then "civic-education-2". */
export function subjectKey(name: string, taken: ReadonlySet<string>): string {
  const base = tidy(name).toLowerCase().normalize("NFKD").replace(/\p{M}+/gu, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "subject";
  let key = base;
  for (let n = 2; taken.has(key); n += 1) key = `${base}-${n}`;
  return key;
}

/** One line of the subjects table as someone left it. */
export interface SubjectLine {
  /** Set when the school already has it. */
  key?: string;
  /** Set for one of ours it does not have yet. */
  subjectId?: string;
  name: string;
  taught: boolean;
  /** Class level -> every class at that level takes it, or none does. A level left out stays as it is. */
  levels: Record<string, boolean>;
}

export interface SubjectPlan {
  subjects: SchoolSubject[];
  add: Array<{ classId: string; subjectKey: string }>;
  remove: Teaching[];
}

/** What saving the subjects table would change. A problem in words when it can't be saved. */
export function planSubjects(lines: readonly SubjectLine[], now: { subjects: readonly SchoolSubject[]; classes: readonly SchoolClass[]; teaching: readonly Teaching[]; offered: readonly OfferedSubject[] }): SubjectPlan | string {
  const plan: SubjectPlan = { subjects: [...now.subjects], add: [], remove: [] };
  const keys = new Set(plan.subjects.map((s) => s.key));
  for (const line of lines) {
    let subject = plan.subjects.find((s) => (line.key ? s.key === line.key : line.subjectId ? s.subjectId === line.subjectId : s.name.toLowerCase() === tidy(line.name).toLowerCase()));
    if (!line.taught) {
      if (!subject) continue;
      plan.remove.push(...now.teaching.filter((t) => t.subjectKey === subject!.key));
      plan.subjects = plan.subjects.filter((s) => s !== subject);
      continue;
    }
    if (!subject) {
      const ours = now.offered.find((o) => (line.subjectId ? o.subjectId === line.subjectId : o.name.toLowerCase() === tidy(line.name).toLowerCase()));
      if (line.key || (line.subjectId && !ours)) return "The list has changed since you opened it. Reload the page and try again.";
      const name = ours?.name ?? tidy(line.name);
      const problem = subjectProblem(name);
      if (problem) return problem;
      const key = subjectKey(name, keys);
      keys.add(key);
      subject = { key, name, ...(ours ? { subjectId: ours.subjectId } : {}) };
      plan.subjects.push(subject);
    }
    for (const c of now.classes) {
      const want = line.levels[c.level];
      const row = now.teaching.find((t) => t.classId === c.id && t.subjectKey === subject!.key);
      if (want === true && !row) plan.add.push({ classId: c.id, subjectKey: subject.key });
      if (want === false && row) plan.remove.push(row);
    }
  }
  if (plan.subjects.length > MAX_SUBJECTS) return `A school can have ${MAX_SUBJECTS} subjects at most.`;
  return plan;
}

/**
 * What a class made later starts with: what another class at its level already takes, otherwise the school's subjects
 * that suit the level (one of ours needs questions for it; one the school typed suits every level).
 */
export function subjectsForNewClass(level: string, now: { subjects: readonly SchoolSubject[]; classes: ReadonlyArray<Pick<SchoolClass, "id" | "level">>; teaching: ReadonlyArray<Pick<Teaching, "classId" | "subjectKey">>; offered: readonly OfferedSubject[] }): string[] {
  const like = now.classes.filter((c) => c.level === level).map((c) => now.teaching.filter((t) => t.classId === c.id).map((t) => t.subjectKey));
  const fullest = like.sort((a, b) => b.length - a.length)[0];
  if (fullest && fullest.length > 0) return fullest;
  return now.subjects.filter((s) => !s.subjectId || now.offered.find((o) => o.subjectId === s.subjectId)?.levels.includes(level)).map((s) => s.key);
}

/** One subject as the school has it now. */
export interface SubjectRow {
  key?: string;
  subjectId?: string;
  name: string;
  taught: boolean;
  /** Level -> whether every class there takes it, some do, or none. Only levels the school has classes at. */
  cells: Record<string, "all" | "some" | "none">;
  /** Levels Mindspark has lessons and questions for. Empty for a subject the school typed. */
  lessons: string[];
}
