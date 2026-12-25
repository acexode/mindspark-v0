import { MAX_GUARDIANS, type Shares } from "@/lib/domain/schools/types";
import type { EducationLevel } from "@/lib/domain/student/types";

/**
 * What one parent may see and do (docs/schools-design.md §4 and §5.3). The one place it is decided: every page, action and
 * view asks here. Tutor chats, homework, notes, boards and interviews are not in the list because no parent may see them,
 * whatever anyone ticks.
 */
export interface ParentSight {
  /** Which days the child studied, and how much. */
  studyDays: boolean;
  /** Results the student typed in: school terms, or GPA. */
  results: boolean;
  /** The progress report, and what it is made of: subjects, exam readiness, mistake patterns. */
  report: boolean;
  /** Marks in a teacher's class tests, once they have closed. */
  classTests: boolean;
  /** What the school itself publishes: report sheets, the register, notices to parents. */
  school: boolean;
  /** Consent, download, delete, a new password. A university student does all of this alone. */
  care: boolean;
}

/** A child at school is seen by their parent. A university student is an adult: each thing is shown only once they tick it. */
export function parentSight(level: EducationLevel, shares: Shares | null): ParentSight {
  if (level === "secondary") return { studyDays: true, results: true, report: true, classTests: true, school: true, care: true };
  return { studyDays: shares?.studyDays === true, results: shares?.results === true, report: shares?.report === true, classTests: false, school: false, care: false };
}

export const seesNothing = (sight: ParentSight): boolean => !sight.studyDays && !sight.results && !sight.report && !sight.classTests;

/** Anything a browser sent, as exactly these three yes-or-no answers. Only a plain `true` is a yes. */
export function readShares(raw: unknown): Shares {
  const value = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  return { studyDays: value.studyDays === true, results: value.results === true, report: value.report === true };
}

/** A student at school can't take a parent off alone (docs/schools-design.md §1, decision 7). A university student can. */
export const mayRemoveParent = (level: EducationLevel): boolean => level === "undergraduate";

export const hasRoom = (linked: number): boolean => linked < MAX_GUARDIANS;
