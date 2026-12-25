import { gapsIn } from "./entry";
import type { CardNotes, Marks, ResultScheme, ResultSheet } from "./types";
import { takesSubject } from "./work-out";

/** How far a class's results have got, and what still stands between them and publishing. */
export interface SubjectProgress {
  key: string;
  name: string;
  teacher: string | null;
  /** Students with any mark, and with every part of it. */
  taking: number;
  complete: number;
  handedIn: { at: string; by: string } | null;
}

export type Stage = "empty" | "marks" | "ready" | "approved" | "published";
export const STAGE_WORDS: Record<Stage, string> = { empty: "Not started", marks: "Marks coming in", ready: "Ready to approve", approved: "Approved", published: "Published" };

export function subjectProgress(subject: { key: string; name: string; teacher: string | null }, students: ReadonlyArray<{ id: string; name: string }>, marksOf: (studentId: string) => Marks | undefined, scheme: ResultScheme, handedIn: SubjectProgress["handedIn"]): SubjectProgress {
  const marks = Object.fromEntries(students.map((s) => [s.id, marksOf(s.id) ?? {}]));
  const taking = students.filter((s) => takesSubject(marks[s.id], scheme.parts)).length;
  return { ...subject, taking, complete: taking - gapsIn(students, marks, scheme.parts).parts.length, handedIn };
}

/** Subjects with marks that nobody has handed in. */
export const stillOut = (subjects: readonly SubjectProgress[]) => subjects.filter((s) => !s.handedIn && s.taking > 0);
/** Subjects nobody has a mark in: they would not be on any card. */
export const leftOff = (subjects: readonly SubjectProgress[]) => subjects.filter((s) => s.taking === 0);

export function stageOf(sheet: Pick<ResultSheet, "status">, subjects: readonly SubjectProgress[]): Stage {
  if (sheet.status !== "open") return sheet.status;
  if (subjects.every((s) => s.taking === 0)) return "empty";
  return subjects.every((s) => s.handedIn) ? "ready" : "marks";
}

export const COMMENT_MAX = 240;
export const hasComment = (notes: CardNotes | undefined) => Boolean(notes?.teacherComment);
/** Rated on everything the school rates. True when it rates nothing. */
export const isRated = (notes: CardNotes | undefined, scheme: Pick<ResultScheme, "ratings">) => scheme.ratings.every((r) => notes?.ratings?.[r.key]);
