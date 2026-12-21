import { averageOf, cumulativeTotals, round2, type Totals } from "./gpa";
import type { AcademicSemester, GradingScale, ProgrammePlan, ScaleGrade } from "./types";

/**
 * The target solver: what average the student needs over the units still to come to finish on a target CGPA.
 *
 *   needed = (target × (done + remaining) − pointsSoFar) / remaining
 *
 * It is exact (no search), rounds the answer up to two places so "at least" stays true, and says plainly when a
 * target cannot be reached, or is already secured whatever happens.
 */

export type TargetStatus = "secured" | "reachable" | "out-of-reach" | "finished-met" | "finished-missed";

export interface RemainingWork {
  units: number;
  /** Semesters with at least one result still to come (entered or not). */
  semesters: number;
}

export interface TargetResult {
  status: TargetStatus;
  target: number;
  current: number | null;
  done: Totals;
  remaining: RemainingWork;
  /** Average grade point needed over the remaining units, rounded up; null when no units remain. */
  needed: number | null;
  /** Final CGPA if every remaining unit earned the top grade, and if every one earned zero. */
  best: number;
  worst: number;
  /** For a reachable target: the two neighbouring grades and the share of units that must be at the higher one. */
  mix: { higher: ScaleGrade; lower: ScaleGrade; higherShare: number } | null;
  sentence: string;
  reason: string;
}

/**
 * Units still to come: courses entered without a result, plus semesters of the programme not entered yet at the
 * usual load. A semester counts as finished once every course in it has a result.
 */
export function remainingWork(semesters: readonly AcademicSemester[], plan: ProgrammePlan): RemainingWork {
  const pendingUnits = semesters.reduce((n, s) => n + s.results.filter((r) => r.grade === null).reduce((m, r) => m + Math.max(0, r.units), 0), 0);
  const openEntered = semesters.filter((s) => s.results.length === 0 || s.results.some((r) => r.grade === null)).length;
  const notEntered = Math.max(0, plan.totalSemesters - semesters.length);
  return { units: pendingUnits + notEntered * plan.unitsPerSemester, semesters: openEntered + notEntered };
}

/** A sensible plan when the student has not set one: the programme length and the average load so far. */
export function defaultPlan(semesters: readonly AcademicSemester[], durationYears: number | null): ProgrammePlan {
  const loads = semesters.map((s) => s.results.reduce((n, r) => n + Math.max(0, r.units), 0)).filter((u) => u > 0);
  const unitsPerSemester = loads.length ? Math.round(loads.reduce((n, u) => n + u, 0) / loads.length) : 20;
  const totalSemesters = Math.max(semesters.length, (durationYears ?? 4) * 2);
  return { totalSemesters, unitsPerSemester };
}

const ceil2 = (v: number) => Math.ceil(v * 100 - 1e-9) / 100;
const fmt = (v: number) => v.toFixed(2);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** The two grades either side of an average, and how many of the units must be at the higher one. */
export function gradeMix(needed: number, scale: GradingScale): TargetResult["mix"] {
  const grades = [...scale.grades].sort((a, b) => b.point - a.point);
  const exact = grades.find((g) => Math.abs(g.point - needed) < 1e-9);
  if (exact) return { higher: exact, lower: exact, higherShare: 1 };
  const higher = [...grades].reverse().find((g) => g.point > needed);
  const lower = grades.find((g) => g.point < needed);
  if (!higher || !lower) return null;
  return { higher, lower, higherShare: (needed - lower.point) / (higher.point - lower.point) };
}

export function mixWords(mix: NonNullable<TargetResult["mix"]>): string {
  if (mix.higher === mix.lower) return `a straight ${mix.higher.grade} average`;
  const pct = Math.ceil(mix.higherShare * 100 - 1e-9);
  if (pct >= 100) return `${mix.higher.grade} in every course`;
  return `about ${pct}% of those units at ${mix.higher.grade} and the rest at ${mix.lower.grade}`;
}

export function solveTarget(input: { semesters: readonly AcademicSemester[]; scale: GradingScale; plan: ProgrammePlan; target: number }): TargetResult {
  const { scale, target } = input;
  const done = cumulativeTotals(input.semesters, scale);
  const currentRaw = averageOf(done);
  const current = currentRaw === null ? null : round2(currentRaw);
  const remaining = remainingWork(input.semesters, input.plan);
  const total = done.units + remaining.units;
  const best = total > 0 ? round2((done.points + remaining.units * scale.maxPoint) / total) : 0;
  const worst = total > 0 ? round2(done.points / total) : 0;
  const base = { target, current, done, remaining, best, worst };
  const span = `your remaining ${plural(remaining.semesters, "semester")} (${remaining.units} units)`;

  if (remaining.units <= 0) {
    const met = current !== null && current >= target;
    return {
      ...base,
      status: met ? "finished-met" : "finished-missed",
      needed: null,
      mix: null,
      sentence: met ? `You finished on ${fmt(current!)}, at or above ${fmt(target)}.` : `There are no units left to change it: you finished on ${current === null ? "no graded units" : fmt(current)}.`,
      reason: "Every semester of your programme has its results in.",
    };
  }

  const needed = (target * total - done.points) / remaining.units;
  if (needed <= 0) {
    return {
      ...base,
      status: "secured",
      needed: 0,
      mix: null,
      sentence: `${fmt(target)} is already secured: even with no points from ${span}, you would finish on ${fmt(worst)}.`,
      reason: `${done.points} points from ${done.units} graded units already average ${fmt(target)} or more over all ${total} units.`,
    };
  }
  if (needed > scale.maxPoint + 1e-9) {
    return {
      ...base,
      status: "out-of-reach",
      needed: ceil2(needed),
      mix: null,
      sentence: `${fmt(target)} is out of reach now: it would take an average of ${fmt(ceil2(needed))} over ${span}, and the most anyone can earn is ${fmt(scale.maxPoint)}. With top marks in everything left, you would finish on ${fmt(best)}.`,
      reason: `Best possible: ${done.points} points so far plus ${remaining.units} units at ${scale.maxPoint}, over ${total} units.`,
    };
  }
  const neededUp = ceil2(needed);
  const mix = gradeMix(needed, scale);
  return {
    ...base,
    status: "reachable",
    needed: neededUp,
    mix,
    sentence: `To finish with ${fmt(target)} you need an average of ${fmt(neededUp)} over ${span}${mix ? `: ${mixWords(mix)}` : ""}.`,
    reason: `(${fmt(target)} × ${total} units − ${done.points} points so far) ÷ ${remaining.units} units still to come, rounded up.`,
  };
}
