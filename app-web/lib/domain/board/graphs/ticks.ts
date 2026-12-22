/** Sensible divisions: how many squares apart to number an axis so the labels neither crowd nor thin out. */
export function squareStep(scale: number, wanted = 44): number {
  const steps = [1, 2, 5];
  for (let power = 0; power < 6; power += 1) {
    for (const s of steps) {
      const step = s * 10 ** power;
      if (step * scale >= wanted) return step;
    }
  }
  return 1_000_000;
}

/** Whole multiples of `step` from `min` to `max`. */
export function multiples(min: number, max: number, step: number): number[] {
  const out: number[] = [];
  for (let i = Math.ceil(min / step); i * step <= max && out.length < 2_000; i += 1) out.push(i * step);
  return out;
}

/** A number as it is written on an axis or beside a point: no 0.30000000000000004, and a real minus sign. */
export function tidy(value: number, places = 2): string {
  const rounded = Number(value.toFixed(places));
  return (Object.is(rounded, -0) ? 0 : rounded).toLocaleString("en-GB", { maximumFractionDigits: places, useGrouping: Math.abs(rounded) >= 10_000 }).replace("-", "−");
}

/** The scales an exam uses: 1, 2 or 5 at some power of ten, and the round angles. */
export const AXIS_SCALES = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 30, 45, 50, 90, 100, 200, 500, 1000] as const;

/** The first scale that fits `span` into `squares`. */
export function scaleFor(span: number, squares: number): number {
  return AXIS_SCALES.find((s) => span / s <= squares) ?? AXIS_SCALES[AXIS_SCALES.length - 1]!;
}
