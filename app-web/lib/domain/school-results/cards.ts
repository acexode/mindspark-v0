import type { AttendanceTotals, CardNotes, ReportCard, ResultSheet } from "./types";
import { tenthsOf, type EarlierTerm, type StudentResult, workOut } from "./work-out";

/** Putting a finished report card together, and reading exact figures back out of one. */
export interface CardFacts {
  sheet: Pick<ResultSheet, "scheme" | "year" | "term" | "nextTermStarts">;
  school: ReportCard["school"];
  className: string;
  level: string;
  termName: string;
  /** The last term of the year: its average is the year's, not the average so far. */
  last: boolean;
  /** ISO date the term ended, if the calendar is still on it. */
  termEnded: string | null;
  /** Who signs: names as they are on this day. */
  teacher: string | null;
  head: string | null;
  now: string;
}

export function cardFor(facts: CardFacts, student: { name: string; admissionNo: string | null }, result: StudentResult, notes: CardNotes, attendance: AttendanceTotals | null): ReportCard {
  const { sheet } = facts;
  const headings = new Map(sheet.scheme.ratingGroups?.map((g) => [g.key, g.name]));
  const said = (text: string | undefined, by: string | null) => (text ? { text, by: by ?? "" } : null);
  return {
    v: 1,
    school: facts.school,
    student: { name: student.name, admissionNo: student.admissionNo },
    className: facts.className,
    level: facts.level,
    year: sheet.year,
    term: sheet.term,
    termName: facts.termName,
    parts: sheet.scheme.parts,
    bands: sheet.scheme.bands,
    ...result,
    ...(result.yearAverage !== undefined && !facts.last ? { yearSoFar: true as const } : {}),
    ratings: sheet.scheme.ratings.flatMap((r) => {
      const value = notes.ratings?.[r.key];
      const group = r.group && headings.get(r.group);
      return value ? [{ name: r.name, value, ...(group ? { group } : {}) }] : [];
    }),
    // No register taken all term is "not kept", not "present 0 times".
    attendance: attendance && attendance.opened > 0 ? attendance : null,
    teacherComment: said(notes.teacherComment, facts.teacher),
    headComment: said(notes.headComment, facts.head),
    nextTermStarts: sheet.nextTermStarts,
    ...(facts.termEnded ? { termEnded: facts.termEnded } : {}),
    publishedAt: facts.now,
    corrections: [],
  };
}

/** Exact totals from a card's own marks: the printed ones are rounded, and an average of rounded numbers drifts. */
export const exactTotals = (card: Pick<ReportCard, "subjects" | "parts">): Record<string, number> => Object.fromEntries(card.subjects.map((s) => [s.key, tenthsOf(s.marks, card.parts)]));

/** A later term's card with its year worked out again, after an earlier term was corrected. Null when nothing on it moves. */
export function withYear(card: ReportCard, id: string, earlier: readonly EarlierTerm[], note: { at: string; said: string }): ReportCard | null {
  if (card.yearAverage === undefined) return null;
  const again = workOut({
    scheme: { parts: card.parts, bands: card.bands, positions: false, comparisons: false },
    subjects: card.subjects,
    students: [{ id, marks: Object.fromEntries(card.subjects.map((s) => [s.key, s.marks])) }],
    earlier,
  }).get(id);
  if (!again) return null;
  const next = { ...card, yearAverage: again.yearAverage, subjects: card.subjects.map((s, i) => ({ ...s, terms: again.subjects[i]!.terms, yearAverage: again.subjects[i]!.yearAverage })) };
  return JSON.stringify(next) === JSON.stringify(card) ? null : { ...next, corrections: [...card.corrections, note] };
}
