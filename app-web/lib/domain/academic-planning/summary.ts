import { classFor, cgpa, cgpaTrail, cumulativeTotals } from "./gpa";
import { termTrend } from "./terms";
import type { AcademicsState, GradingScale, TermResultsState } from "./types";

/**
 * One line for the progress report: the CGPA and class (university) or the latest term average and its change
 * (secondary), in words that read the same to a student and a parent. Null when nothing has been entered.
 */
export function schoolResultsLine(input: { academics?: AcademicsState; termResults?: TermResultsState; scale: GradingScale | null }): string | null {
  const { academics, termResults, scale } = input;
  if (academics && scale) {
    const value = cgpa(academics.semesters, scale);
    if (value === null) return null;
    const semesters = cgpaTrail(academics.semesters, scale).filter((t) => t.gpa !== null).length;
    const units = cumulativeTotals(academics.semesters, scale).units;
    const cls = classFor(value, scale);
    return `CGPA ${value.toFixed(2)} of ${scale.maxPoint.toFixed(2)}${cls ? ` (${cls.name})` : ""} after ${semesters} semester${semesters === 1 ? "" : "s"}, ${units} units, as entered by the student.`;
  }
  if (termResults) {
    const last = termTrend(termResults.terms).filter((p) => p.average !== null).at(-1);
    if (!last) return null;
    const change = last.change === null || Math.abs(last.change) < 1 ? "" : last.change > 0 ? `, up ${last.change} points on the term before` : `, down ${Math.abs(last.change)} points on the term before`;
    return `${last.label} average ${last.average}%${change}, from school report cards entered by the student.`;
  }
  return null;
}
