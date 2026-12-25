/**
 * Shapes for results, GPA and grade targets. Framework-free: plain data in, plain data out.
 *
 * University: `StudentProfile.academics`, a list of semesters with each course's credit units and grade, on a
 * grading scale that is content (`content/grading-scales/`) or one the student typed in.
 * Secondary: `StudentProfile.termResults`, school term scores out of 100 per subject, and WAEC/NECO grade targets.
 */

import type { KeptCard } from "@/lib/domain/school-cards/types";

/** One grade on a scale, highest first in the list. `min` is the lowest score (out of 100) that earns it. */
export interface ScaleGrade {
  grade: string;
  point: number;
  min?: number;
}

/** A class of degree (or diploma): the lowest CGPA that earns it. Highest first in the list. */
export interface DegreeClass {
  name: string;
  min: number;
}

export interface GradingScale {
  id: string;
  name: string;
  shortName: string;
  institutionType: "university" | "polytechnic" | "custom";
  maxPoint: number;
  grades: ScaleGrade[];
  classes: DegreeClass[];
  /** False until a person has checked it against an institution's handbook. */
  checked: boolean;
  note?: string;
}

/** One course result. `grade` is null while the result is not out yet; `expected` is the student's what-if. */
export interface CourseResult {
  id: string;
  /** The Mindspark course (a subject id) when the course came from the student's programme. */
  courseId?: string;
  code?: string;
  title: string;
  units: number;
  grade: string | null;
  expected?: string;
}

export interface AcademicSemester {
  id: string;
  /** 1–7. */
  year: number;
  semester: 1 | 2;
  results: CourseResult[];
}

/** How long the programme is, for the target solver. Defaults come from the programme and the semesters entered. */
export interface ProgrammePlan {
  totalSemesters: number;
  unitsPerSemester: number;
}

export interface AcademicsState {
  /** A scale id from content, or "custom" for `customScale`. */
  scaleId: string;
  customScale?: GradingScale;
  semesters: AcademicSemester[];
  targetCgpa?: number;
  plan?: ProgrammePlan;
  updatedAt: string;
}

/** A course from the student's programme, as the GPA page offers it: units fill in when it is picked. */
export interface CourseOption {
  courseId: string;
  code: string;
  title: string;
  units: number;
  semester: 1 | 2 | null;
  /** 1–6, from the course's earliest year. */
  year: number | null;
}

/* ------------------------------------------------------------------ secondary */

export interface TermScore {
  /** The Mindspark subject id when the subject is one we teach. */
  subjectId?: string;
  name: string;
  /** Out of 100; null while the student has not typed it yet. */
  score: number | null;
}

export interface SchoolTerm {
  id: string;
  /** JSS1 … SS3. */
  classLevel: string;
  term: 1 | 2 | 3;
  results: TermScore[];
}

export interface TermResultsState {
  terms: SchoolTerm[];
  /** Report cards from schools the student has left (lib/server/school-cards/keep.ts). Never taken from what a browser sends. */
  fromSchool?: KeptCard[];
  /** WAEC/NECO grade the student is aiming for, keyed by subject id. */
  ssceTargets?: Record<string, string>;
  updatedAt: string;
}
