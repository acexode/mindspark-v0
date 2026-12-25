import { classFor, cgpa, cgpaTrail, cumulativeTotals } from "./gpa";
import { withSchoolTerms } from "@/lib/domain/school-cards/kept";
import { termTrend } from "./terms";
import type { AcademicsState, GradingScale, SchoolTerm, TermResultsState } from "./types";

/** Terms a school has published, newest first, and the school's name for each by term id. */
export interface PublishedTerms {
  terms: SchoolTerm[];
  schools: Record<string, string>;
}

/**
 * One line for the progress report: the CGPA and class (university) or the latest term average and its change
 * (secondary), in words that read the same to a student and a parent. Null when nothing has been entered.
 */
export function schoolResultsLine(input: { academics?: AcademicsState; termResults?: TermResultsState; published?: PublishedTerms | null; scale: GradingScale | null }): string | null {
  const { academics, termResults, published, scale } = input;
  if (academics && scale) {
    const value = cgpa(academics.semesters, scale);
    if (value === null) return null;
    const semesters = cgpaTrail(academics.semesters, scale).filter((t) => t.gpa !== null).length;
    const units = cumulativeTotals(academics.semesters, scale).units;
    const cls = classFor(value, scale);
    return `CGPA ${value.toFixed(2)} of ${scale.maxPoint.toFixed(2)}${cls ? ` (${cls.name})` : ""} after ${semesters} semester${semesters === 1 ? "" : "s"}, ${units} units, as entered by the student.`;
  }
  if (termResults || published) {
    const last = termTrend(withSchoolTerms(termResults?.terms ?? [], published?.terms ?? [])).filter((p) => p.average !== null).at(-1);
    if (!last) return null;
    const change = last.change === null || Math.abs(last.change) < 1 ? "" : last.change > 0 ? `, up ${last.change} points on the term before` : `, down ${Math.abs(last.change)} points on the term before`;
    const school = published?.schools[last.termId];
    return `${last.label} average ${last.average}%${change}, ${school ? `published by ${school}` : "from school report cards entered by the student"}.`;
  }
  return null;
}
