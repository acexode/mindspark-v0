import type { CardSubject, GradeBand, Mark, Marks, ResultPart, ResultScheme } from "./types";

/**
 * From marks to everything on a report card: totals, grades, places, averages. Pure; the one place any of it is worked out.
 *
 * What is rounded, and when:
 * - Marks may have one decimal place, so everything is added up in whole tenths. 0.1 + 0.2 is 3 tenths, never 0.30000000000000004.
 * - A subject's total is PRINTED as a whole number, a half going up: 69.5 is printed 70.
 * - Its GRADE goes by the printed total, so nobody ever reads "70, B" beside a key that says A starts at 70.
 * - Averages, places, highest and lowest come from the totals BEFORE that rounding: 69.5 is behind 70 and never ties with it.
 * - Averages are printed to one decimal place. Two students may both read 61.3 and still have different places.
 * - Places: the same result shares a place and the next one is skipped (1, 2, 2, 4). They are compared as exact fractions.
 */

/** A subject's marks added up, in tenths. Absent counts as 0; so does a part with no mark, which `missingParts` finds first. */
export const tenthsOf = (marks: Marks, parts: readonly ResultPart[]): number =>
  parts.reduce((n, p) => {
    const mark = marks[p.key];
    return n + (typeof mark === "number" ? Math.round(mark * 10) : 0);
  }, 0);

/** Tenths to the whole number that is printed. */
export const printed = (tenths: number): number => Math.round(tenths / 10);
/** A mean to one decimal place. The tiny nudge keeps a true half from falling to the wrong side in binary. */
const oneDecimal = (value: number): number => Math.round(value * 10 + 1e-9) / 10;
/** A mean of tenths, printed to one decimal place. */
const meanOf = (tenths: readonly number[]): number => oneDecimal(tenths.reduce((a, b) => a + b, 0) / tenths.length / 10);

export function gradeFor(total: number, bands: readonly GradeBand[]): GradeBand {
  return bands.find((b) => total >= b.min) ?? bands.at(-1)!;
}

/** Any mark at all, absent included, means they take the subject. Marks for a part the scheme doesn't have are ignored. */
export const takesSubject = (marks: Marks | undefined, parts: readonly ResultPart[]): boolean => Boolean(marks) && parts.some((p) => (marks![p.key] ?? null) !== null);

/** Parts still without a mark for someone who takes the subject. These are asked about by name, never counted as 0 in silence. */
export const missingParts = (marks: Marks | undefined, parts: readonly ResultPart[]): ResultPart[] => (takesSubject(marks, parts) ? parts.filter((p) => (marks![p.key] ?? null) === null) : []);

export const sameMark = (a: Mark | undefined, b: Mark | undefined): boolean => (a ?? null) === (b ?? null);

/** Someone's result as an exact fraction: tenths won over subjects taken. */
interface Standing {
  sum: number;
  of: number;
}
/** Above 0 when `a` did better. Whole numbers only, so equal really is equal. */
const compare = (a: Standing, b: Standing) => a.sum * b.of - b.sum * a.of;
const placeOf = (one: Standing, all: readonly Standing[]): number => 1 + all.filter((other) => compare(other, one) > 0).length;

export interface SubjectName {
  key: string;
  name: string;
  subjectId?: string;
}
export interface StudentMarks {
  id: string;
  /** Subject key -> marks. */
  marks: Readonly<Record<string, Marks>>;
}
/** One earlier term of the year: student -> subject key -> total in tenths. A student with no card that term is not in it. */
export type EarlierTerm = ReadonlyMap<string, Readonly<Record<string, number>>>;

export interface WorkOutInput {
  scheme: Pick<ResultScheme, "parts" | "bands" | "positions" | "comparisons" | "overall">;
  /** In the order they are printed. */
  subjects: readonly SubjectName[];
  students: readonly StudentMarks[];
  /** The terms before this one, oldest first: in the last term of the year, and in the others if the school shows them. */
  earlier?: readonly EarlierTerm[];
}

/** The part of a card that is worked out. */
export interface StudentResult {
  subjects: CardSubject[];
  total: number;
  outOf: number;
  average: number;
  /** Students with a result: the "of 30" in "3rd of 30". */
  classSize: number;
  position?: number;
  classAverage?: number;
  classHighest?: number;
  classLowest?: number;
  yearAverage?: number;
  overall?: { grade: string; remark: string };
}

/** Every student who takes at least one subject. Someone with no marks anywhere has no result and is not in it, or in the class size. */
export function workOut({ scheme, subjects, students, earlier }: WorkOutInput): Map<string, StudentResult> {
  const { parts, bands } = scheme;
  /** Subject key -> student -> tenths, over those who take it. */
  const won = new Map(subjects.map((s) => [s.key, new Map(students.flatMap((x) => (takesSubject(x.marks[s.key], parts) ? [[x.id, tenthsOf(x.marks[s.key]!, parts)] as const] : [])))]));
  const standings = new Map<string, Standing>();
  for (const { id } of students) {
    const theirs = subjects.flatMap((s) => won.get(s.key)!.get(id) ?? []);
    if (theirs.length > 0) standings.set(id, { sum: theirs.reduce((a, b) => a + b, 0), of: theirs.length });
  }
  const everyone = [...standings.values()];
  const classAverage = everyone.length > 0 ? oneDecimal(everyone.reduce((n, s) => n + s.sum / s.of, 0) / everyone.length / 10) : 0;

  const averages = everyone.map((s) => oneDecimal(s.sum / s.of / 10));

  const results = new Map<string, StudentResult>();
  for (const { id, marks } of students) {
    const standing = standings.get(id);
    if (!standing) continue;
    const years: number[] = [];
    const lines = subjects.flatMap((subject): CardSubject[] => {
      const all = won.get(subject.key)!;
      const tenths = all.get(id);
      if (tenths === undefined) return [];
      const total = printed(tenths);
      const { grade, remark } = gradeFor(total, bands);
      const line: CardSubject = { ...subject, marks: Object.fromEntries(parts.map((p) => [p.key, marks[subject.key]![p.key] ?? null])), total, grade, remark };
      const totals = [...all.values()];
      if (scheme.positions) line.position = placeOf({ sum: tenths, of: 1 }, totals.map((sum) => ({ sum, of: 1 })));
      if (scheme.comparisons) Object.assign(line, { classAverage: meanOf(totals), highest: printed(Math.max(...totals)), lowest: printed(Math.min(...totals)) });
      if (earlier) {
        const terms = [...earlier.map((t) => t.get(id)?.[subject.key] ?? null), tenths];
        const there = terms.filter((t): t is number => t !== null); // a term they didn't take it doesn't pull the average down
        line.terms = terms.map((t) => (t === null ? null : printed(t)));
        line.yearAverage = meanOf(there);
        years.push(there.reduce((a, b) => a + b, 0) / there.length);
      }
      return [line];
    });
    const average = oneDecimal(standing.sum / standing.of / 10);
    const whole = gradeFor(average, bands);
    results.set(id, {
      subjects: lines,
      total: printed(standing.sum),
      outOf: standing.of * 100,
      average,
      classSize: everyone.length,
      ...(scheme.positions ? { position: placeOf(standing, everyone) } : {}),
      ...(scheme.comparisons ? { classAverage, classHighest: Math.max(...averages), classLowest: Math.min(...averages) } : {}),
      ...(earlier ? { yearAverage: oneDecimal(years.reduce((a, b) => a + b, 0) / years.length / 10) } : {}),
      ...(scheme.overall ? { overall: { grade: whole.grade, remark: whole.remark } } : {}),
    });
  }
  return results;
}
