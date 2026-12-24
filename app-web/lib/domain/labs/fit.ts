/** A straight line through points by least squares: what "the line of best fit" means when the app draws one. */
export interface LineFit {
  gradient: number;
  intercept: number;
  /** Coefficient of determination, 0–1: how close the points lie to the line. */
  r2: number;
}

export interface Point {
  x: number;
  y: number;
}

/** Null for fewer than two points or points with no spread in x (a vertical line has no gradient). */
export function leastSquares(points: readonly Point[]): LineFit | null {
  const n = points.length;
  if (n < 2) return null;
  const mx = points.reduce((s, p) => s + p.x, 0) / n;
  const my = points.reduce((s, p) => s + p.y, 0) / n;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (const p of points) {
    sxx += (p.x - mx) ** 2;
    sxy += (p.x - mx) * (p.y - my);
    syy += (p.y - my) ** 2;
  }
  if (sxx === 0) return null;
  const gradient = sxy / sxx;
  const intercept = my - gradient * mx;
  const r2 = syy === 0 ? 1 : (sxy * sxy) / (sxx * syy);
  return { gradient, intercept, r2 };
}

/** The table's points for two columns, skipping rows with either cell blank. */
export function pointsFrom(rows: ReadonlyArray<Record<string, number | null>>, x: string, y: string): Point[] {
  const points: Point[] = [];
  for (const row of rows) {
    const px = row[x];
    const py = row[y];
    if (typeof px === "number" && typeof py === "number" && Number.isFinite(px) && Number.isFinite(py)) points.push({ x: px, y: py });
  }
  return points;
}

/** Whether a value is within a tolerance of a reference: a percent of the reference, an absolute amount, or either. */
export function withinTolerance(value: number, reference: number, tolerance: { percent?: number; absolute?: number }): boolean {
  const gap = Math.abs(value - reference);
  const byPercent = tolerance.percent !== undefined ? (Math.abs(reference) * tolerance.percent) / 100 : -1;
  const byAbsolute = tolerance.absolute ?? -1;
  return gap <= Math.max(byPercent, byAbsolute) + 1e-9;
}

/**
 * "Nice" axis ticks for a range: 4–7 steps of 1, 2 or 5 × a power of ten, starting at or below zero. With `free` they
 * start just below the smallest value instead, for readings a long way from zero.
 */
export function niceTicks(min: number, max: number, target = 5, free = false): number[] {
  const lo = free ? min : Math.min(0, min);
  const span = Math.max(max - lo, 1e-9);
  const raw = span / target;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => span / s <= target + 1) ?? 10 * power;
  const ticks: number[] = [];
  for (let v = Math.floor(lo / step) * step; v <= max + step * 0.999; v += step) ticks.push(Number(v.toFixed(10)));
  return ticks;
}
