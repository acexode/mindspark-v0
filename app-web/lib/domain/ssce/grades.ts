import type { GradeBand } from "./types";

/** The WAEC grade a percentage falls in. Bands come from content, highest first, the last starting at 0. */
export function gradeFor(percent: number, bands: readonly GradeBand[]): GradeBand {
  const p = Math.max(0, Math.min(100, percent));
  return bands.find((b) => p >= b.min) ?? bands[bands.length - 1];
}

/** Whether a grade is the credit grade or better (C6 or above for admission). */
export function isCredit(grade: string, bands: readonly GradeBand[], creditGrade: string): boolean {
  const at = bands.findIndex((b) => b.grade === grade);
  const credit = bands.findIndex((b) => b.grade === creditGrade);
  return at >= 0 && credit >= 0 && at <= credit;
}

/** Percentage points still needed to reach the credit grade, or 0 if already there. */
export function pointsToCredit(percent: number, bands: readonly GradeBand[], creditGrade: string): number {
  const credit = bands.find((b) => b.grade === creditGrade);
  return credit ? Math.max(0, Math.ceil(credit.min - percent)) : 0;
}
