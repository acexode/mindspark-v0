import type { DrillRecord, OpenDrill } from "@/lib/domain/exam-analytics/drill";

/** Shapes shared by the UTME domain functions. Framework-free: plain data in, plain data out. */
/** One attempt, compressed for storage: [correct 1|0, ISO date (yyyy-mm-dd), source]. */
export type EvidenceSource = "m" | "d" | "p"; // mock, diagnostic, practice
export type LineEvidence = [0 | 1, string, EvidenceSource];

export interface LineStat {
  attempts: number;
  correct: number;
  /** Most recent attempts first, capped (see MAX_RECENT in evidence.ts). */
  recent: LineEvidence[];
}

export type LineStats = Record<string, LineStat>;

export type MockKind = "full" | "subject" | "diagnostic";

export interface SubjectTally {
  correct: number;
  total: number;
}

export interface MockSummary {
  id: string;
  kind: MockKind;
  /** ISO timestamp of submission. */
  at: string;
  perSubject: Record<string, SubjectTally>;
  /** Sum of the per-subject scores (each out of 100) for the subjects sat. */
  score: number;
  /** Seconds actually used. */
  secondsUsed: number;
}

export interface ReviewItem {
  questionId: string;
  /** yyyy-mm-dd the question comes back. */
  dueOn: string;
  /** 1, 3 or 7: the gap that produced dueOn. A correct answer at step 7 clears it. */
  step: 1 | 3 | 7;
}

export interface UtmeState {
  courseId?: string;
  /** English plus three. */
  subjectIds: string[];
  /** yyyy-mm-dd. */
  examDate: string;
  minutesPerDay: { weekday: number; weekend: number };
  setupAt: string;
  diagnosticAt?: string;
  /** Set by the diagnostic and refreshed after each full mock, so bands do not flip day to day. */
  targets?: SubjectTarget[];
  lineStats: LineStats;
  mocks: MockSummary[];
  reviewQueue: ReviewItem[];
  /** Keyed by yyyy-mm-dd. */
  planDays: Record<string, { assigned: number; done: number }>;
  /** Today's set, frozen when first opened so it does not reshuffle as questions are answered. */
  todaySet?: { date: string; questionIds: string[]; reviewCount: number; focus: FocusLine[] };
  /** Reported after the real exam, to calibrate predictions. */
  actualResult?: { total: number; reportedAt: string };
  /** Timed drills finished, newest first (the coach's drill; see exam-analytics/drill.ts). */
  drills?: DrillRecord[];
  /** Timed drills under way, with what has been marked so far. */
  openDrills?: OpenDrill[];
}

/** What the domain needs to know about a question. Answer keys never travel in this shape. */
export interface QuestionRef {
  id: string;
  subtopicId: string;
  lineId: string;
  difficulty: 1 | 2 | 3;
  optionCount: number;
  passageId?: string;
}

export type Band = "easy" | "hard";

export interface SubjectTarget {
  subjectId: string;
  band: Band;
  target: number;
  reason: string;
}

export interface Range {
  low: number;
  mid: number;
  high: number;
}

export interface SubjectPrediction extends Range {
  subjectId: string;
  /** Attempts that fed the estimate. */
  evidence: number;
}

export interface Prediction {
  subjects: SubjectPrediction[];
  total: Range;
  reason: string;
}

export type Phase = 1 | 2 | 3;

/** A syllabus line the day's set concentrates on, and why. */
export interface FocusLine {
  lineId: string;
  subjectId: string;
  title: string;
  count: number;
  accuracy: number | null;
  reason: string;
}
