import type { StepId } from "@/lib/domain/simulations/salt-analysis/reactions";

/**
 * The virtual lab's assessed flow, as data: objective → prediction → bench → results table → plot → analysis →
 * conclusion. Readings, analysis and conclusions are all checked on the server; these are the shapes it returns
 * and keeps.
 */

/** One row of the results table: a value per column id, or null for a blank cell. */
export type LabRow = Record<string, number | null>;

/** One row of an observation practical's notebook: the step done, and what was written under Observation and Inference. */
export interface TestRecord {
  step: StepId;
  observation: string | null;
  inference: string | null;
}

/** What the unknown salt was said to be: an ion's id, or the formula's two counts as "2:3". */
export const NAMING_PARTS = ["cation", "anion", "formula"] as const;
export type NamingPart = (typeof NAMING_PARTS)[number];

export interface NamingResult {
  value: string;
  ok: boolean;
  tries: number;
}

export interface CellCheck {
  ok: boolean;
  /** Plain words for a cell that is not right: what to look at, never the expected number. */
  reason?: string;
}

export interface RowCheck {
  cells: Record<string, CellCheck>;
  ok: boolean;
}

export interface ReadingsCheck {
  rows: RowCheck[];
  /** Problems with the table as a whole: too few rows, readings bunched together, titres that do not agree. */
  problems: string[];
  /** Cells checked and cells right, over the rows that count. */
  ok: number;
  total: number;
  /** Every row right and no table problem: the plot and the analysis can open. */
  complete: boolean;
}

export type ReferenceBasis = "your-readings" | "accepted";

export interface AnalysisReference {
  value: number;
  basis: ReferenceBasis;
}

export interface AnalysisCheck {
  ok: boolean;
  tries: number;
  value: number;
  /** Plain words: within tolerance, or which way and what to recheck. */
  reason: string;
  /** Shown once the item is settled (right, or out of tries). */
  reference?: AnalysisReference;
}

/** An experiment in progress: the seed fixes the bench; the rest is filled in as the student goes. */
export interface ActiveLab {
  labId: string;
  seed: number;
  startedAt: string;
  prediction?: { optionId: string; correct: boolean };
  rows?: LabRow[];
  readings?: { ok: number; total: number; complete: boolean };
  analysis?: Record<string, { value: number; ok: boolean; tries: number }>;
  /** Observation practicals only: the notebook, the cells ever wrong at a check, and the salt as named so far. */
  notebook?: TestRecord[];
  missed?: string[];
  naming?: Partial<Record<NamingPart, NamingResult>>;
}

/** A finished experiment, kept for the Labs list and the student's own record. */
export interface LabAttempt {
  labId: string;
  at: string;
  seed: number;
  predictionCorrect: boolean | null;
  readings: { ok: number; total: number };
  analysis: { earned: number; outOf: number };
  conclusion: { marks: number; outOf: number };
  /** Whole experiment, 0–100. */
  percent: number;
  /** Who ticked the conclusion guide points. */
  method: "self" | "ai";
  rows: LabRow[];
  /** Observation practicals only. */
  notebook?: TestRecord[];
}

export interface LabState {
  active: Record<string, ActiveLab>;
  /** Newest first, capped. */
  attempts: LabAttempt[];
}

/** The prediction once made: what was picked, whether it held, and why. */
export interface PredictionReveal {
  optionId: string;
  correct: boolean;
  correctOptionId: string;
  explanation: string;
}
