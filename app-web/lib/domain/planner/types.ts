import type { RecommendationCandidate } from "@/lib/domain/recommendations/recommend";

/** One study session is half an hour: long enough for a lesson or a practice set, short enough to start. */
export const SLOT_MINUTES = 30;

/** Monday first, matching the week view. Index 0 = Monday … 6 = Sunday. */
export type DayMinutes = [number, number, number, number, number, number, number];

export type SlotKind = "learn" | "practise" | "revise" | "review" | "quiz";
export type MarkStatus = "done" | "skipped";

/** What the student told us. Stored on the profile; the plan is derived, except for the sessions kept for today. */
export interface PlannerSettings {
  /** The date exams start, `YYYY-MM-DD`. Applies to every subject without its own date. */
  examDate: string;
  /** Per-subject (per-course) exam dates, for university students. */
  subjectExamDates: Record<string, string>;
  dayMinutes: DayMinutes;
  /** The day the student first set the planner up; earlier days were never planned. */
  startedOn?: string;
  updatedAt: string;
}

/** A slot the student marked, kept as a snapshot so it survives re-planning. */
export interface PlanMark {
  key: string;
  status: MarkStatus;
  subjectId: string;
  subtopicId: string;
  kind: SlotKind;
  title: string;
  at: string;
}

/**
 * One of today's sessions, kept from the first time the student saw it. Without this, studying a session changes the
 * mastery the plan is worked out from, and the session is replaced by another before it can be marked done.
 */
export interface KeptSession {
  subjectId: string;
  /** The subject's own id for a whole-subject quiz. */
  subtopicId: string;
  kind: SlotKind;
  reason: string;
  /** Answers on this subtopic when the session was planned, to tell whether it has been worked on since. */
  answersThen: number;
}

export interface PlannerState {
  settings: PlannerSettings;
  /** Today's sessions as first shown. Ignored on any other day; dropped when the settings change. */
  today?: { date: string; sessions: KeptSession[] };
  /** Keyed by `YYYY-MM-DD`. Trimmed to recent weeks. */
  marks: Record<string, PlanMark[]>;
}

export interface PlannerSubject {
  id: string;
  name: string;
  /** Subtopics before the student's starting point and never practised: not planned as new work, not counted as weak. */
  placedPast?: ReadonlySet<string>;
  /** Route slug, for the whole-subject quiz link. */
  slug: string;
  accent: string;
  /** Subtopics the student can work on now, in curriculum order. */
  candidates: RecommendationCandidate[];
  /**
   * University only: how much this course matters for the CGPA (credit units × room to improve, from the GPA page),
   * as a weight multiplier around 1 and a short note for the reason line. Absent when there is nothing to go on.
   */
  gradePriority?: { factor: number; note: string };
  /**
   * From the knowledge graph: for a stuck subtopic, the earlier one most likely holding it back and why
   * (`rootCauses` in lib/domain/knowledge-graph). Repair then starts with the cause.
   */
  rootCauses?: Record<string, { subtopicId: string; reason: string }>;
}

export interface PlanSlot {
  /** Stable within a day: `date|subtopicId|kind`. */
  key: string;
  date: string;
  kind: SlotKind;
  subjectId: string;
  subjectName: string;
  accent: string;
  subtopicId: string;
  title: string;
  /** Topic name, or the subject for a quiz. */
  context: string;
  href: string;
  minutes: number;
  reason: string;
  status: MarkStatus | null;
}

export interface PlanDay {
  date: string;
  /** Mon, Tue … */
  label: string;
  isToday: boolean;
  past: boolean;
  minutes: number;
  slots: PlanSlot[];
  /** Past days only: sessions that were planned but never marked. */
  unmarked: number;
  /** Set when no study happens that day, e.g. "Rest day" or "After your exams". */
  note: string | null;
}

export interface SubjectShare {
  subjectId: string;
  name: string;
  accent: string;
  slots: number;
  averageMastery: number;
  daysToExam: number | null;
  reason: string;
}

export interface WeekPlan {
  days: PlanDay[];
  shares: SubjectShare[];
  /** Nearest exam still ahead, if any. */
  nextExam: { date: string; days: number; subjectNames: string[] } | null;
  totals: { planned: number; done: number; skipped: number; minutes: number };
}
