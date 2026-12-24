import type { DrillRecord, OpenDrill } from "@/lib/domain/exam-analytics/drill";
import type { LineStats } from "@/lib/domain/utme/types";

/** Shapes for WAEC/NECO prep. Framework-free: plain data in, plain data out. */

export type SsceMockKind = "objective";

export interface SsceMockSummary {
  id: string;
  subjectId: string;
  /** ISO timestamp of submission. */
  at: string;
  correct: number;
  total: number;
  secondsUsed: number;
}

/** One self- or AI-assisted marking of a written answer. The answer text itself is kept, briefly, for review. */
export interface TheoryAttempt {
  questionId: string;
  subjectId: string;
  /** ISO timestamp. */
  at: string;
  /** Indexes of marking-guide points the student credited. */
  awarded: number[];
  points: number;
  /** "self": ticked by the student. "ai": the student saved what the AI suggested (possibly changed). */
  method: "self" | "ai";
  answer: string;
}

export interface SsceState {
  startedAt: string;
  /** Keyed by ssce syllabus line id; same record shape as UTME. */
  lineStats: LineStats;
  mocks: SsceMockSummary[];
  /** Newest first. */
  theory: TheoryAttempt[];
  /** Timed drills finished, newest first (the coach's drill; see exam-analytics/drill.ts). */
  drills?: DrillRecord[];
  /** Timed drills under way, with what has been marked so far. */
  openDrills?: OpenDrill[];
}

/** A grade band from content/exams/ssce/exam.json, highest first. */
export interface GradeBand {
  grade: string;
  min: number;
  label: string;
}
