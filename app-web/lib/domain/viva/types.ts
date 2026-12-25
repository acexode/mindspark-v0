import type { Curriculum } from "@/lib/domain/student/curriculum";
import type { EducationLevel } from "@/lib/domain/student/types";

/**
 * The viva and interview simulator (plan 5.2): a panel of two or three examiners questions the student about their
 * own document (a project report, a proposal, a CV), a course module, what they wrote about themselves, or a set
 * topic. Every question the panel asks points at the part of the source it is about. Nothing here touches mastery.
 */

export type VivaKindId =
  | "project-defence"
  | "siwes"
  | "seminar"
  | "proposal"
  | "oral-exam"
  | "technical-interview"
  | "scholarship"
  | "admission"
  | "project-presentation"
  | "oral-english";

/** What the panel reads before it questions the student. */
export type SourceKind = "document" | "course" | "brief" | "topic";

export type PersonaId =
  | "supervisor"
  | "external"
  | "industry"
  | "siwes-industry"
  | "siwes-school"
  | "coordinator"
  | "lecturer"
  | "second-examiner"
  | "lead-engineer"
  | "hiring-manager"
  | "panel-chair"
  | "teacher"
  | "community"
  | "principal"
  | "science-judge"
  | "engineer-judge"
  | "oral-examiner"
  | "oral-second";

export interface Persona {
  id: PersonaId;
  /** A name for the screen, e.g. "Dr Funmi Adebayo". */
  name: string;
  /** e.g. "Your supervisor". */
  role: string;
  /** Shown on the panel card: what this examiner listens for, in a few words each. */
  listensFor: string[];
  /** The examiner's focus, written into their part of the prompt. */
  focus: string;
}

export type SessionLength = "short" | "standard";

export interface VivaKind {
  id: VivaKindId;
  level: EducationLevel;
  title: string;
  /** One line under the title on the choice card. */
  blurb: string;
  source: SourceKind;
  /** What the student brings, e.g. "Your project report". */
  sourceLabel: string;
  /** Who sits on the panel, the chair first. */
  panel: PersonaId[];
  /** How many main questions, by length. Follow-ups come on top. */
  questions: Record<SessionLength, number>;
  /** Most follow-ups in one session, by engine: the local model runs a simpler panel. */
  followUps: Record<VivaEngine, number>;
  /** What the panel calls the occasion in its prompt, e.g. "final-year project defence". */
  occasion: string;
  /** "igcse": the panel is told the student may live in any country. Set by `sessionKind`, never in the list. */
  curriculum?: Curriculum;
}

/** "online": an online model runs the panel. "local": the model on this laptop runs a simpler one. */
export type VivaEngine = "online" | "local";

export interface VivaSection {
  /** "s1", "s2"… in document order. */
  id: string;
  title: string;
  text: string;
  /** False for parts a panel does not question (contents, references, appendices, dedication…). */
  askable: boolean;
}

/**
 * Where a question comes from. A model's question quotes a phrase from a section, or from one of the student's own
 * answers (a follow-up); a question from Mindspark's own notes points at a section by its heading.
 */
export type Citation =
  | { from: "section"; sectionId: string; quote: string }
  | { from: "answer"; turnId: string; quote: string }
  | { from: "heading"; sectionId: string };

/** "model": written by the panel's model and checked against the source. "notes": built by code from the headings. */
export type QuestionSource = "model" | "notes";

export interface PlannedQuestion {
  personaId: PersonaId;
  question: string;
  cite: Citation;
  by: QuestionSource;
}

export interface VivaTurn extends PlannedQuestion {
  id: string;
  kind: "main" | "follow-up";
  /** Server time the question was put to the student. */
  askedAt: string;
  answer?: string;
  answeredAt?: string;
  /** The student chose to move on without answering. */
  passed?: boolean;
}

/** 1 needs work, 2 getting there, 3 good, 4 strong. */
export type RubricScore = 1 | 2 | 3 | 4;

export interface RubricScores {
  clarity: RubricScore;
  accuracy: RubricScore;
  depth: RubricScore;
  /** How well the student handled being challenged or pressed. */
  challenge: RubricScore;
}

export interface AnswerFeedback {
  turnId: string;
  scores: RubricScores;
  comment: string;
  /** One concrete way to make the answer stronger. */
  better: string;
}

export interface PrepareItem {
  question: string;
  /** The section it is about, when it is about one. */
  sectionId?: string;
  why: string;
}

/** One thing to fix, in the document (document sessions) or in how the student answers (the rest). */
export interface FixItem {
  text: string;
  sectionId?: string;
  /** The words of the document the fix is about. */
  quote?: string;
  /** "model": the panel's AI feedback, grounded in a quoted passage. "check": Mindspark's own check of the headings. */
  by: "model" | "check";
}

export interface VivaReport {
  createdAt: string;
  /** Which model wrote it, for the label. */
  source: string;
  promptVersion: string;
  overall: string;
  answers: AnswerFeedback[];
  prepare: PrepareItem[];
  fixes: FixItem[];
  /** "document" when the fixes are about the student's document, "answers" otherwise. */
  fixesAbout: "document" | "answers";
}

export type VivaStatus = "ready" | "live" | "finished";

export interface VivaSourceInfo {
  kind: SourceKind;
  fileName?: string;
  /** Oral exam: the course and module the questions come from. */
  courseId?: string;
  topicId?: string;
  /** Oral English: the set topic. */
  topic?: string;
  totalChars: number;
  /** The document was longer than the panel reads. */
  truncated: boolean;
}

export interface VivaSession {
  id: string;
  kind: VivaKindId;
  title: string;
  createdAt: string;
  updatedAt: string;
  source: VivaSourceInfo;
  sections: VivaSection[];
  settings: { length: SessionLength; timerSeconds: number | null };
  status: VivaStatus;
  /** Set when the panel is called in. */
  engine?: VivaEngine;
  /** Main questions still to come. Server-only: the browser sees a question only when it is asked. */
  plan: PlannedQuestion[];
  turns: VivaTurn[];
  /** Questions a model wrote that were dropped because their quote was not in the source. */
  dropped: number;
  /** The student's curriculum when the session was made, if it is not the usual one. */
  curriculum?: Curriculum;
  report?: VivaReport;
}
