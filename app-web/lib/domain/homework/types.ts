import type { LineCheck } from "@/lib/domain/maths-workspace/check";
import type { TutorMode } from "@/lib/domain/tutor/fallback";

/**
 * The homework assistant (plan 4.6): a student brings their own questions (typed, a document, or a photo), confirms
 * what was read, and gets help that never hands over the answer. Sessions live in a per-profile session store
 * (lib/server/homework/store.ts), never on the profile; only bank questions answered from here touch mastery.
 */
export type HomeworkSource = "typed" | "pdf" | "docx" | "txt" | "md" | "photo";

/** The three ways to ask for help, and the tutor mode each one runs in. */
export type HelpMode = "hint" | "guide" | "teach";
export const HELP_MODES: readonly HelpMode[] = ["hint", "guide", "teach"];
export const HELP_TUTOR_MODE: Readonly<Record<HelpMode, TutorMode>> = { hint: "hint", guide: "check-my-thinking", teach: "explain" };

/** Where a homework question sits in the curriculum. */
export interface HomeworkMapping {
  subtopicId: string;
  /** "model": a model confirmed the word match; "match": words only (no model); "student": the student chose it. */
  by: "model" | "match" | "student";
  /** Other subtopics the matcher considered, offered under "Not this?". */
  alternatives: string[];
}

/**
 * The answer a model worked out privately, so a help reply can be checked for giving it away. Server only: it never
 * reaches the browser (`toPublicSession`) and is never shown, even after the student finishes.
 */
export interface PrivateAnswer {
  /** In a few words or LaTeX: "x = 2, y = 3", "Abuja", "B". */
  finalAnswer: string;
  /** Every number the final answer states. */
  values: number[];
  /** The right option's letter, for a multiple choice question. */
  option?: string | null;
  /** Up to four short words or phrases that would give a worded answer away. */
  keyPhrases: string[];
}

export interface HelpTurn {
  role: "student" | "tutor";
  mode: HelpMode;
  text: string;
  /** Tutor turns: "ai" from a model, "offline" built by code (no model, a limit, or a reply that gave the answer away). */
  source?: "ai" | "offline";
  /** Teach me: the similar example the turn was taught from (content, shown beside the reply). */
  example?: { kind: "worked" | "bank"; id: string };
  at: string;
}

export type ReviewKind = "maths" | "tutor" | "unavailable";

export interface AttemptReview {
  at: string;
  kind: ReviewKind;
  /** LaTeX lines (maths) or the written working (one entry). */
  lines: string[];
  /** Maths only: the step checker's verdict per line. */
  checks?: LineCheck[];
  firstProblem?: number | null;
  solved?: boolean;
  /** The question's own line 0, for the maths view. */
  start?: string;
  /** Feedback in words: the tutor's, or a plain message. */
  text?: string;
  source?: "ai" | "offline";
}

/** Bank questions offered for one homework question, and what happened to each. */
export interface BankSet {
  questionIds: string[];
  /** question id -> right on the first try from here. */
  answered: Record<string, boolean>;
  /** The student chose to skip (the understanding check only). */
  skipped?: boolean;
}

export interface HomeworkItem {
  id: string;
  /** As numbered on the sheet: "1", "2(a)". */
  label?: string;
  text: string;
  mapping: HomeworkMapping | null;
  /** Server only. Undefined: not worked out yet; null: tried and failed. */
  solution?: PrivateAnswer | null;
  check?: BankSet;
  turns: HelpTurn[];
  attempt?: AttemptReview;
  practice?: BankSet;
}

export interface HomeworkSession {
  id: string;
  createdAt: string;
  /** The session store's field; homework never expires on its own (the store keeps the 20 most recent). */
  deadline: string;
  title: string;
  source: HomeworkSource;
  fileName?: string;
  /** "confirm": the student is checking what was read. "working": questions confirmed and mapped. */
  stage: "confirm" | "working";
  /** "model" read it with a model; "split" split it by its numbering, with no model. */
  readBy: "model" | "split";
  items: HomeworkItem[];
}

/** What the browser may see: everything except the private answers. */
export type PublicHomeworkItem = Omit<HomeworkItem, "solution">;
export type PublicHomeworkSession = Omit<HomeworkSession, "items"> & { items: PublicHomeworkItem[] };

export function toPublicSession(session: HomeworkSession): PublicHomeworkSession {
  return { ...session, items: session.items.map(toPublicItem) };
}

export function toPublicItem(item: HomeworkItem): PublicHomeworkItem {
  const copy: Partial<HomeworkItem> = { ...item };
  delete copy.solution;
  return copy as PublicHomeworkItem;
}

export const MAX_ITEMS = 12;
export const MAX_ITEM_CHARS = 1_500;
export const MAX_TYPED_CHARS = 8_000;
export const MIN_ITEM_CHARS = 4;
/** Help turns kept per question; older ones drop off the front. */
export const MAX_TURNS = 30;
export const MAX_MESSAGE_CHARS = 1_200;
