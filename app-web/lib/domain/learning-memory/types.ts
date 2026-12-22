/**
 * AI learning memory (plan 3.4): what Mindspark remembers about how a student learns, in a fixed shape.
 *
 * Only three things are stored, on `StudentProfile.memory`: the student's own goals, their preferences, and the
 * facts they removed. Everything else is derived on read from the evidence log and the profile, so it cannot
 * drift and needs no migration. Learning facts only: never anything about the student's life, health or family.
 */

export const EXPLANATION_STYLES = ["short", "step-by-step", "examples-first"] as const;
export type ExplanationStyle = (typeof EXPLANATION_STYLES)[number];
export const PACES = ["slow", "normal"] as const;
export type Pace = (typeof PACES)[number];

export interface MemoryGoal {
  id: string;
  /** The student's own words. */
  text: string;
  /** yyyy-mm-dd */
  setOn: string;
}

export interface MemoryPreferences {
  explanationStyle?: ExplanationStyle;
  pace?: Pace;
}

/** What `StudentProfile.memory` holds. Absent until the student first changes something. */
export interface StoredMemory {
  goals: MemoryGoal[];
  preferences: MemoryPreferences;
  /** Keys of derived facts the student removed (see `factKey`). They are never derived again. */
  hidden: string[];
  /** ISO time of "Forget everything": evidence before it is not read for memory. Marks and mastery are untouched. */
  since?: string;
}

/** What helped: how the tutor did, as recorded with each tutor turn, or a worked example the student went through to the end. */
export const HELP_STRATEGIES = ["worked-example", "analogy", "diagram", "hint", "alternate"] as const;
export type HelpStrategy = (typeof HELP_STRATEGIES)[number];

export interface Struggle {
  subtopicId: string;
  name: string;
  /** yyyy-mm-dd of the first wrong answer counted. */
  since: string;
  /** Plain words, built by code: "4 of your last 6 answers were wrong". */
  reason: string;
}

export interface MisconceptionFact {
  id: string;
  /** The catalogue's short name for the mistake. */
  name: string;
  /** yyyy-mm-dd of the latest hit. */
  on: string;
}

export interface HelpedFact {
  subtopicId: string;
  name: string;
  strategy: HelpStrategy;
  on: string;
}

/** Key points a student left out when they explained a lesson in Teach Me Back. */
export interface StillToExplain {
  subtopicId: string;
  name: string;
  /** Key point texts, at most two. */
  points: string[];
  coverage: number;
  on: string;
}

export interface LastSession {
  on: string;
  subtopicId: string;
  name: string;
  /** What happened, built by code: "You answered 6 questions and got 4 right." */
  note: string;
  /** What was tricky, when something was: a misconception's name or a missed key point. */
  tricky?: string;
}

export interface LearningMemory {
  goals: Array<MemoryGoal & { fromOnboarding?: boolean }>;
  struggles: Struggle[];
  misconceptions: MisconceptionFact[];
  whatHelped: HelpedFact[];
  stillToExplain: StillToExplain[];
  preferences: MemoryPreferences;
  lastSession?: LastSession;
  hidden: string[];
}

/**
 * Content lookups the derivation needs. Injected so the domain stays pure; the server passes the content loader.
 * Each returns null for an id it does not know, and a fact that cannot be named is dropped.
 */
export interface MemoryCatalogue {
  subtopicName(subtopicId: string): string | null;
  misconceptionName(misconceptionId: string): string | null;
  /** The misconception a wrong option maps to, read from the answer key on the server. */
  misconceptionFor(questionId: string, optionId: string): string | null;
  keyPointText(subtopicId: string, pointId: string): string | null;
}

export const EMPTY_STORED_MEMORY: StoredMemory = { goals: [], preferences: {}, hidden: [] };
