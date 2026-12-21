/**
 * The exam coach's inputs and outputs. Everything here is pure data: the server builds an `AnalysisInput`
 * from a stored session, and the analysis never changes a score.
 */

/**
 * One thing that happened during a timed paper. `t` is always the server's clock: the browser only says
 * which question is on screen, never when.
 */
export interface MockEvent {
  t: string;
  q: string;
  e: "view" | "answer" | "change" | "flag" | "unflag";
  opt?: string;
}

/** A full UTME mock is 180 questions; this leaves room for about ten events each. */
export const EVENT_CAP = 2000;

export interface AnalysisSection {
  subjectId: string;
  name: string;
  questionIds: string[];
  /** Marks one question is worth in the score shown to the student (UTME: 100 ÷ questions; WAEC: 1). */
  weight: number;
}

export interface AnalysisQuestion {
  subtopicId: string;
  correctOptionId?: string;
  /** Mastery of the subtopic before this paper was marked, 0–100, if known. */
  mastery?: number;
  /** Number of options, for the chance a guess is right. Defaults to 4. */
  optionCount?: number;
}

export interface AnalysisInput {
  startedAt: string;
  deadline: string;
  submittedAt: string;
  sections: AnalysisSection[];
  questions: Record<string, AnalysisQuestion>;
  answers: Record<string, string>;
  marks: Record<string, boolean>;
  events?: MockEvent[];
}

export interface Span {
  q: string;
  section: number;
  /** Seconds from the start of the paper. */
  from: number;
  to: number;
}

export interface SectionTiming {
  subjectId: string;
  name: string;
  questions: number;
  answered: number;
  correct: number;
  seconds: number;
  /** Median seconds on the questions the student looked at; null with fewer than MIN_FOR_MEDIAN. */
  medianSeconds: number | null;
}

export interface QuarterStat {
  /** 1 to 4, by time used. */
  quarter: number;
  answered: number;
  correct: number;
}

export type FindingKind = "rushed" | "changes" | "fatigue" | "sinks" | "skipped-strengths" | "blanks" | "avoidable";

export interface Finding {
  kind: FindingKind;
  /** "fix" costs marks; "keep" is a habit that earned marks and is worth keeping. */
  tone: "fix" | "keep";
  /** Marks the habit cost (or, for "keep", earned), in the score's own units, to one decimal place. */
  marksAtStake: number;
  /** The questions involved, in paper order. */
  questionIds: string[];
  /** The subject most involved, when one stands out. */
  subjectId?: string;
  /** Numbers the wording uses, so the text is built from the same figures the ranking used. */
  facts: Record<string, number>;
  /** Plain account of how the finding was worked out. */
  reason: string;
}

export interface PlanRow {
  subjectId: string;
  name: string;
  questions: number;
  minutes: number;
  secondsPerQuestion: number;
  /** Minutes actually spent on this section last time, from the trail. */
  usedMinutes: number;
}

export interface TimePlan {
  rows: PlanRow[];
  /** Minutes left at the end to check flagged questions and fill any blank. */
  reviewMinutes: number;
  totalMinutes: number;
  reason: string;
}

export interface CoachAnalysis {
  /** False for sessions from before the trail existed: only the score-based parts are available. */
  hasEvents: boolean;
  /** The trail hit EVENT_CAP, so the end of the paper is missing from timing. */
  capped: boolean;
  secondsAllowed: number;
  secondsUsed: number;
  spans: Span[];
  sections: SectionTiming[];
  quarters: QuarterStat[];
  findings: Finding[];
  plan: TimePlan | null;
  /** Time-sink question ids, to mark on the timeline. */
  sinkIds: string[];
}
