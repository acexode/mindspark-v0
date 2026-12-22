import type { PointStatus } from "@/lib/domain/teach-back/types";
import type { StageAnswer } from "./grade";
import type { NumericNote } from "./numeric";

/**
 * The student's challenge record (`StudentProfile.challenges`): challenges in progress, keyed by challenge id, and
 * finished attempts, newest first. Written only on the server, through `updateProfile`.
 */
export interface StageRecord {
  tries: number;
  /** Hints opened on this stage. Each costs XP, never marks. */
  hints: number;
  earned: number;
  ok: boolean;
  settled: boolean;
  /** The last answer, so a reload shows it. */
  answer?: StageAnswer;
  message?: string;
  note?: NumericNote | null;
}

export interface ExplanationRecord {
  coverage: number;
  mode: "quick" | "ai";
  points: Array<{ id: string; status: PointStatus; evidence?: string }>;
  incorrect: Array<{ text: string; correction: string }>;
}

export interface ActiveChallenge {
  challengeId: string;
  startedAt: string;
  stages: Record<string, StageRecord>;
  /** The closing explanation, once checked. The text itself is not kept. */
  explanation?: ExplanationRecord;
}

export interface XpBreakdown {
  /** Up to 50, in proportion to the marks. */
  accuracy: number;
  /** 15 for a run with no hints at 50% or more. */
  noHints: number;
  /** Up to 10, in proportion to the explanation's coverage. */
  explanation: number;
  /** 4 for every hint opened. */
  hintCost: number;
  /** What this run is worth, never below 0. */
  total: number;
  /** What was added to the student's XP: only the improvement on their best run. */
  awarded: number;
}

export interface ChallengeAttempt {
  challengeId: string;
  at: string;
  earned: number;
  outOf: number;
  percent: number;
  hints: number;
  /** Explanation coverage, 0–100, when the student wrote one. */
  explanation: number | null;
  xp: XpBreakdown;
  /** Whether this finish counted for mastery (the first finish of a challenge only). */
  countedForMastery: boolean;
  stages: Record<string, { earned: number; outOf: number }>;
}

export interface ChallengeState {
  active: Record<string, ActiveChallenge>;
  attempts: ChallengeAttempt[];
  /** Topics whose mastery has already been met with the offer of a challenge, so it is made once. */
  offered?: string[];
}
