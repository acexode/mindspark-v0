/**
 * Turning a trail of pointer samples into a pen stroke. Three pure steps: smooth the shake out as the pen moves,
 * thin the points when it lifts, and give the line a body whose width follows the pressure (or, with a mouse or
 * finger, the speed: slow is thick, quick is thin, as ink is).
 */
const DIMS = 3;

/** One more sample, eased toward the pointer so the line does not shake. `ease` 1 follows exactly. */
export function pushPoint(pts: number[], x: number, y: number, pressure: number, ease: number): number[] {
  const n = pts.length;
  if (n === 0) return [x, y, pressure];
  const px = pts[n - 3]!;
  const py = pts[n - 2]!;
  const pp = pts[n - 1]!;
  return [...pts, px + (x - px) * ease, py + (y - py) * ease, pp + (pressure - pp) * 0.35];
}

/** Pressure made up from speed, for pointers that report none. `step` is the distance moved, in line widths. */
export function pressureFromSpeed(step: number): number {
  return Math.max(0.25, Math.min(0.75, 0.75 - step * 0.055));
}

/** Drops points that a straight line between their neighbours passes within `tolerance` of (Ramer–Douglas–Peucker). */
export function thin(pts: readonly number[], tolerance: number): number[] {
  const n = pts.length / DIMS;
  if (n <= 2) return [...pts];
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const stack: Array<[number, number]> = [[0, n - 1]];
  while (stack.length > 0) {
    const [first, last] = stack.pop()!;
    let far = tolerance;
    let at = -1;
    for (let i = first + 1; i < last; i += 1) {
      const d = offSegment(pts[i * 3]!, pts[i * 3 + 1]!, pts[first * 3]!, pts[first * 3 + 1]!, pts[last * 3]!, pts[last * 3 + 1]!);
      if (d > far) {
        far = d;
        at = i;
      }
    }
    if (at > 0) {
      keep[at] = 1;
      stack.push([first, at], [at, last]);
    }
  }
  const out: number[] = [];
  for (let i = 0; i < n; i += 1) if (keep[i]) out.push(pts[i * 3]!, pts[i * 3 + 1]!, pts[i * 3 + 2]!);
  return out;
}

/** Rounded for saving: a thousandth of a square is well under a pixel at any zoom. */
export function rounded(pts: readonly number[]): number[] {
  return pts.map((v, i) => (i % 3 === 2 ? Math.round(v * 100) / 100 : Math.round(v * 1000) / 1000));
}

export function offSegment(x: number, y: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy;
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len));
  return Math.hypot(ax + dx * t - x, ay + dy * t - y);
}

/** Half the width at a point: 0.5 pressure gives the nominal width. */
export const halfWidth = (w: number, pressure: number) => (w / 2) * (0.45 + 1.1 * pressure);

/**
 * The outline of a pen stroke, once round: down one side, over the end, back up the other. Flat x, y pairs, to be
 * joined with curves through the midpoints. A stroke that never moved gives an empty list (draw a dot).
 */
export function outline(pts: readonly number[], w: number): number[] {
  const line = densify(pts, w * 1.2);
  const n = line.length / DIMS;
  if (n < 2) return [];
  const left: number[] = [];
  const right: number[] = [];
  for (let i = 0; i < n; i += 1) {
    const before = Math.max(0, i - 1);
    const after = Math.min(n - 1, i + 1);
    const dx = line[after * 3]! - line[before * 3]!;
    const dy = line[after * 3 + 1]! - line[before * 3 + 1]!;
    const d = Math.hypot(dx, dy);
    if (d === 0) continue;
    // The ends taper a little, as a nib lands and lifts.
    const end = Math.min(i, n - 1 - i);
    const r = halfWidth(w, line[i * 3 + 2]!) * (end === 0 ? 0.55 : end === 1 ? 0.85 : 1);
    const x = line[i * 3]!;
    const y = line[i * 3 + 1]!;
    left.push(x - (dy / d) * r, y + (dx / d) * r);
    right.push(y - (dx / d) * r, x + (dy / d) * r);
  }
  return [...left, ...right.reverse()];
}

/** Fills long gaps with points on a smooth curve through the kept ones, so a thinned stroke is as round as it was. */
export function densify(pts: readonly number[], gap: number): number[] {
  const n = pts.length / DIMS;
  if (n < 3) return [...pts];
  const out: number[] = [];
  const at = (i: number, d: number) => pts[Math.max(0, Math.min(n - 1, i)) * 3 + d]!;
  const span = (i: number) => (i < 0 || i >= n - 1 ? 0 : Math.hypot(at(i + 1, 0) - at(i, 0), at(i + 1, 1) - at(i, 1)));
  for (let i = 0; i < n - 1; i += 1) {
    const length = span(i);
    // How much of each neighbouring chord the curve follows: by length, so uneven points neither loop nor flatten.
    const lead = length / (span(i - 1) + length || 1);
    const trail = length / (length + span(i + 1) || 1);
    const steps = Math.max(1, Math.min(24, Math.ceil(length / gap)));
    for (let s = 0; s < steps; s += 1) {
      const t = s / steps;
      for (let d = 0; d < 2; d += 1) out.push(hermite(at(i, d), at(i + 1, d), (at(i + 1, d) - at(i - 1, d)) * lead, (at(i + 2, d) - at(i, d)) * trail, t));
      out.push(at(i, 2) + (at(i + 1, 2) - at(i, 2)) * t);
    }
  }
  out.push(at(n - 1, 0), at(n - 1, 1), at(n - 1, 2));
  return out;
}

/** From `a` to `b`, leaving and arriving along the given directions. */
function hermite(a: number, b: number, leave: number, arrive: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * a + (t3 - 2 * t2 + t) * leave + (-2 * t3 + 3 * t2) * b + (t3 - t2) * arrive;
}
