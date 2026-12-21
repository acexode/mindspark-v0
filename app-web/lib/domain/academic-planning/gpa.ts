import type { AcademicSemester, CourseResult, DegreeClass, GradingScale, ScaleGrade } from "./types";

/**
 * GPA arithmetic. A GPA is the unit-weighted average of grade points: Σ(units × point) / Σ units, over courses
 * with a result. An F counts (zero points, its units still in the total), as in Nigerian universities. A grade the
 * scale does not know is left out rather than guessed.
 */

export interface Totals {
  units: number;
  points: number;
}

export const EMPTY_TOTALS: Totals = { units: 0, points: 0 };

/** Two decimal places, as transcripts print it. */
export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function gradeOn(scale: GradingScale, grade: string | null | undefined): ScaleGrade | null {
  if (!grade) return null;
  return scale.grades.find((g) => g.grade === grade) ?? null;
}

/** The grade a score out of 100 earns, for scales whose grades carry score bands. */
export function gradeForScore(scale: GradingScale, score: number): ScaleGrade | null {
  const banded = scale.grades.filter((g) => g.min !== undefined);
  if (banded.length === 0) return null;
  const s = Math.max(0, Math.min(100, score));
  return banded.find((g) => s >= (g.min ?? 0)) ?? banded[banded.length - 1];
}

/** Units and points for a list of results. `useExpected` counts a pending course at its what-if grade. */
export function totalsOf(results: readonly CourseResult[], scale: GradingScale, useExpected = false): Totals {
  let units = 0;
  let points = 0;
  for (const r of results) {
    const g = gradeOn(scale, r.grade) ?? (useExpected ? gradeOn(scale, r.expected) : null);
    if (!g || !(r.units > 0)) continue;
    units += r.units;
    points += r.units * g.point;
  }
  return { units, points };
}

export function addTotals(a: Totals, b: Totals): Totals {
  return { units: a.units + b.units, points: a.points + b.points };
}

/** Unrounded; null with no graded units. */
export function averageOf(t: Totals): number | null {
  return t.units > 0 ? t.points / t.units : null;
}

export function semesterGpa(semester: AcademicSemester, scale: GradingScale): number | null {
  const avg = averageOf(totalsOf(semester.results, scale));
  return avg === null ? null : round2(avg);
}

export function cumulativeTotals(semesters: readonly AcademicSemester[], scale: GradingScale, useExpected = false): Totals {
  return semesters.reduce((t, s) => addTotals(t, totalsOf(s.results, scale, useExpected)), EMPTY_TOTALS);
}

export function cgpa(semesters: readonly AcademicSemester[], scale: GradingScale, useExpected = false): number | null {
  const avg = averageOf(cumulativeTotals(semesters, scale, useExpected));
  return avg === null ? null : round2(avg);
}

/** The class a (rounded) CGPA falls in, or null below the lowest class or on a scale without classes. */
export function classFor(value: number | null, scale: GradingScale): DegreeClass | null {
  if (value === null) return null;
  return scale.classes.find((c) => value >= c.min) ?? null;
}

/** The CGPA after each semester, in order, for the trend line. */
export function cgpaTrail(semesters: readonly AcademicSemester[], scale: GradingScale): Array<{ semesterId: string; gpa: number | null; cgpa: number | null }> {
  let running = EMPTY_TOTALS;
  return semesters.map((s) => {
    const own = totalsOf(s.results, scale);
    running = addTotals(running, own);
    const gpa = averageOf(own);
    const cum = averageOf(running);
    return { semesterId: s.id, gpa: gpa === null ? null : round2(gpa), cgpa: cum === null ? null : round2(cum) };
  });
}

/** Courses whose result is not out yet. */
export function pendingResults(semesters: readonly AcademicSemester[]): Array<{ semester: AcademicSemester; result: CourseResult }> {
  return semesters.flatMap((semester) => semester.results.filter((r) => r.grade === null).map((result) => ({ semester, result })));
}

/** Semesters in study order. */
export function sortSemesters<T extends Pick<AcademicSemester, "year" | "semester">>(semesters: readonly T[]): T[] {
  return [...semesters].sort((a, b) => a.year - b.year || a.semester - b.semester);
}

export function semesterLabel(s: Pick<AcademicSemester, "year" | "semester">): string {
  return `Year ${s.year}, ${s.semester === 1 ? "first" : "second"} semester`;
}
