import { gradeOn, pendingResults } from "./gpa";
import type { AcademicSemester, GradingScale } from "./types";

/**
 * Which courses deserve the most study time: credit units × room to improve. A 4-unit course where the student is
 * weak moves the CGPA four times as much as a 1-unit course they are already good at.
 *
 * Room to improve (0–1) comes from, in order: the grade the student expects (what-if), their Mindspark mastery in
 * the course, or a middle guess when there is no evidence. Only courses whose result is not out yet are ranked:
 * a published grade cannot be studied up.
 */

export type RoomSource = "expected" | "mastery" | "unknown";

export interface CoursePriority {
  resultId: string;
  courseId?: string;
  label: string;
  units: number;
  room: number;
  score: number;
  source: RoomSource;
  reason: string;
}

const UNKNOWN_ROOM = 0.5;

export function rankPriorities(semesters: readonly AcademicSemester[], scale: GradingScale, mastery: Readonly<Record<string, number>>): CoursePriority[] {
  return pendingResults(semesters)
    .filter(({ result }) => result.units > 0)
    .map(({ result }) => {
      const label = result.code ? `${result.code} ${result.title}` : result.title;
      const expected = gradeOn(scale, result.expected);
      const known = result.courseId !== undefined ? mastery[result.courseId] : undefined;
      let room: number;
      let source: RoomSource;
      let reason: string;
      if (expected) {
        room = scale.maxPoint > 0 ? (scale.maxPoint - expected.point) / scale.maxPoint : 0;
        source = "expected";
        reason =
          room === 0
            ? `${result.units} units, and you expect the top grade. Keep it ticking over.`
            : `${result.units} units, and you expect ${expected.grade}. Each step up adds ${result.units} grade points.`;
      } else if (known !== undefined) {
        room = 1 - Math.max(0, Math.min(100, known)) / 100;
        source = "mastery";
        reason = `${result.units} units, and your mastery here is ${Math.round(known)}%.`;
      } else {
        room = UNKNOWN_ROOM;
        source = "unknown";
        reason = `${result.units} units. Pick an expected grade below to rank it properly.`;
      }
      return { resultId: result.id, courseId: result.courseId, label, units: result.units, room, score: result.units * room, source, reason };
    })
    .sort((a, b) => b.score - a.score || b.units - a.units || a.label.localeCompare(b.label));
}

/** The planner's weight multiplier per course: 0.8 for the lowest priority up to 1.3 for the highest. */
export const FACTOR_MIN = 0.8;
export const FACTOR_MAX = 1.3;

export function plannerFactors(priorities: readonly CoursePriority[]): Record<string, number> {
  const linked = priorities.filter((p) => p.courseId);
  if (linked.length < 2) return {};
  const top = Math.max(...linked.map((p) => p.score));
  const factors: Record<string, number> = {};
  for (const p of linked) {
    const f = top > 0 ? FACTOR_MIN + (FACTOR_MAX - FACTOR_MIN) * (p.score / top) : 1;
    // A course listed twice (a retake) keeps its higher priority.
    factors[p.courseId!] = Math.max(factors[p.courseId!] ?? 0, Math.round(f * 100) / 100);
  }
  return factors;
}
