import type { TeachBackError } from "@/lib/content/teach-back-schema";

/**
 * Teach Me Back: a student explains a subtopic in their own words and sees which key points they covered.
 * The spec is what the server marks against; only the prompt and the number of points reach the browser before
 * the student has written something.
 */
export type PointStatus = "covered" | "partly" | "missing";

export interface SpecPoint {
  id: string;
  text: string;
  /** Follow-up question for this point. */
  ask?: string;
  /** Phrases for the quick check. Empty when the points come from objectives (then only a model can mark). */
  accept: readonly string[];
}

export interface TeachBackSpec {
  subtopicId: string;
  /** What the student is asked, including who to explain it to. */
  prompt: string;
  /** "content": written key points, quick check available. "objectives": built from objectives, model only. */
  source: "content" | "objectives";
  points: readonly SpecPoint[];
  errors: readonly TeachBackError[];
}

export interface PointResult {
  id: string;
  status: PointStatus;
  /** The student's own words that show the point, when there are some. */
  evidence?: string;
}

export interface IncorrectStatement {
  /** What the student wrote (a quote) or the wrong idea it shows. */
  text: string;
  correction: string;
  keyPoint?: string;
}

/** "quick": the offline phrase check. "ai": a model marked it and the code checked its quotes. */
export type MarkingMode = "quick" | "ai";

export interface Marking {
  mode: MarkingMode;
  points: PointResult[];
  incorrect: IncorrectStatement[];
}

/** One saved attempt per subtopic: the last answer, so the student can reread it, and its result. */
export interface TeachBackAttempt {
  /** The subtopic id. */
  id: string;
  answer: string;
  /** The follow-up question asked, and the student's answer to it once given. */
  followUp?: { pointId: string; question: string; answer?: string };
  marking: Marking;
  coverage: number;
  savedAt: string;
  /** Storage needs one; an attempt never expires. */
  deadline: string;
  submittedAt?: string;
}

/** What `StudentProfile.teachBack` keeps per subtopic. */
export interface TeachBackRecord {
  /** Best coverage, 0 to 100. */
  best: number;
  /** Local date the Teaching Mastery badge was earned; set once. */
  badgeOn?: string;
  lastOn: string;
}

export type TeachBackState = Record<string, TeachBackRecord>;
