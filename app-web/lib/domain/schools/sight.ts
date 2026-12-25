import type { SchoolClass, Staff, Teaching } from "./types";

/**
 * Who at a school may see what (docs/schools-design.md §4). The one place that table is written as code: pages and
 * queries ask here and never work it out again. Tutor chats, homework, notes, boards and interviews are not in the list
 * because no one at a school may ever see them, whatever their job.
 */
export type SchoolSight =
  | "tests" // class test results
  | "topics" // how well each student knows the topics of a subject
  | "patterns" // mistake patterns: counts for the class, never names
  | "exams" // exam readiness
  | "list" // the class list and log-in help
  | "marks" // entering and reading the school's own marks in one subject
  | "results" // a class's whole result sheet: every subject, comments, the finished cards
  | "register" // taking and reading the class register
  | "whole-school"; // totals by class, never one student's learning

export interface Viewer {
  staff: Pick<Staff, "id" | "admin" | "leftAt">;
  /** What this person teaches. */
  teaching: ReadonlyArray<Pick<Teaching, "classId" | "subjectKey" | "staffId">>;
  /** Classes they are the class teacher of. */
  classes: ReadonlyArray<Pick<SchoolClass, "id" | "classTeacherId">>;
}

export interface SightTarget {
  classId?: string;
  subjectKey?: string;
}

export function maySee(viewer: Viewer, what: SchoolSight, { classId, subjectKey }: SightTarget = {}): boolean {
  const { staff } = viewer;
  if (staff.leftAt) return false;
  if (what === "whole-school") return staff.admin;
  if (!classId) return false;
  const classTeacher = viewer.classes.some((c) => c.id === classId && c.classTeacherId === staff.id);
  const teaches = subjectKey !== undefined && viewer.teaching.some((t) => t.classId === classId && t.subjectKey === subjectKey && t.staffId === staff.id);
  switch (what) {
    case "tests":
    case "topics":
      return teaches || classTeacher;
    case "marks":
      return teaches || classTeacher || staff.admin;
    case "results":
    case "register":
      return classTeacher || staff.admin;
    case "patterns":
      return teaches;
    case "exams":
      return classTeacher;
    case "list":
      return classTeacher || staff.admin;
  }
}
