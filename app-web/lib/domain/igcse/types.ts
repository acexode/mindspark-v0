import type { Verdict } from "./marking";

/** Shapes for IGCSE exam practice. Framework-free: plain data in, plain data out. */

/** What the computer decided about one part, kept as it was decided. */
export interface PartMark {
  verdict: Verdict;
  marks: number;
  note?: string;
}

/** Keyed by `partKey`: "sec.….w01/b(i)". */
export type PartMarks = Record<string, PartMark>;
/** Lines of the working the student ticked for themselves, keyed by `partKey`. */
export type PartTicks = Record<string, number[]>;

/** Marks from the computer and marks the student ticked are never added up without saying so. */
export interface Tally {
  computer: number;
  ticked: number;
  outOf: number;
  /** Marks of parts we could not read: not lost, waiting to be typed again. */
  waiting: number;
}

export interface SectionTally extends Tally {
  sectionId: string;
}

/** One paper taken, on the profile. The answers themselves are in the session store. */
export interface PaperRecord {
  id: string;
  subjectId: string;
  /** "2" or "4": the exam file's paper id. */
  paperId: string;
  /** ISO timestamp of handing in. */
  at: string;
  tally: Tally;
  sections: SectionTally[];
  questionIds: string[];
  secondsUsed: number;
  /** The student has said the marking is done. */
  finished: boolean;
}

/** How a question went the last time it was done: marks by part label, computer's and ticked together. */
export interface QuestionRecord {
  /** ISO date. */
  on: string;
  from: "paper" | "practice";
  times: number;
  /** Part label to [marks, out of]. */
  parts: Record<string, [number, number]>;
}

/** The practice question that is marked but whose method marks are still to be ticked. One at a time. */
export interface OpenPractice {
  questionId: string;
  answers: Record<string, string>;
  marks: PartMarks;
  at: string;
}

export interface IgcseState {
  startedAt: string;
  /** Newest first. */
  papers: PaperRecord[];
  questions: Record<string, QuestionRecord>;
  open?: OpenPractice;
}

export const MAX_PAPER_RECORDS = 40;

export const freshIgcseState = (now = new Date()): IgcseState => ({ startedAt: now.toISOString(), papers: [], questions: {} });
