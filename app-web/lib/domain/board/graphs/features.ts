import type { Fn } from "./curve";

/** The points an exam asks for, found by looking along the curve and then closing in on each one. */
export type FeatureKind = "x-axis" | "y-axis" | "highest" | "lowest" | "turn" | "centre" | "meet" | "corner";
export interface Feature {
  kind: FeatureKind;
  x: number;
  y: number;
}

const STEPS = 600;

function bisect(f: Fn, a: number, b: number): number {
  let fa = f(a);
  for (let i = 0; i < 80; i += 1) {
    const mid = (a + b) / 2;
    const fm = f(mid);
    if (fm === 0) return mid;
    if (Math.sign(fm) === Math.sign(fa)) {
      a = mid;
      fa = fm;
    } else b = mid;
  }
  return (a + b) / 2;
}

/** Where |f| is least between a and b, by golden sections. */
function least(f: Fn, a: number, b: number): number {
  const g = (Math.sqrt(5) - 1) / 2;
  let c = b - g * (b - a);
  let d = a + g * (b - a);
  for (let i = 0; i < 90; i += 1) {
    if (f(c) < f(d)) b = d;
    else a = c;
    c = b - g * (b - a);
    d = a + g * (b - a);
  }
  return (a + b) / 2;
}

const samples = (f: Fn, x0: number, x1: number) => Array.from({ length: STEPS + 1 }, (_, i) => x0 + ((x1 - x0) * i) / STEPS).map((x) => [x, f(x)] as const);

/** Every x where f is 0 between x0 and x1, touching ones included; jumps across 0 are not crossings. */
export function roots(f: Fn, x0: number, x1: number): number[] {
  const pts = samples(f, x0, x1);
  const height = Math.max(...pts.map(([, y]) => (Number.isNaN(y) ? 0 : Math.min(Math.abs(y), 1e6))), 1e-9);
  const found: number[] = [];
  const add = (x: number) => {
    const clean = snap(x);
    if (!found.some((r) => Math.abs(r - clean) < (x1 - x0) / STEPS)) found.push(clean);
  };
  for (let i = 1; i < pts.length; i += 1) {
    const [a, fa] = pts[i - 1]!;
    const [b, fb] = pts[i]!;
    if (fa === 0) add(a);
    if (Number.isNaN(fa) || Number.isNaN(fb)) continue;
    if (fb === 0 && i === pts.length - 1) add(b);
    if (fa * fb < 0) {
      const x = bisect(f, a, b);
      if (Math.abs(f(x)) < height * 1e-4) add(x);
      continue;
    }
    const next = pts[i + 1]?.[1] ?? NaN;
    if (Math.abs(fb) < Math.abs(fa) && Math.abs(fb) <= Math.abs(next) && fb * next > 0) {
      const x = least((t) => Math.abs(f(t)), a, pts[i + 1]![0]);
      if (Math.abs(f(x)) < height * 1e-9) add(x);
    }
  }
  return found.sort((p, q) => p - q);
}

/** Highest and lowest points inside the window (not its edges). */
export function turningPoints(f: Fn, x0: number, x1: number): Feature[] {
  const pts = samples(f, x0, x1);
  const out: Feature[] = [];
  for (let i = 1; i < pts.length - 1; i += 1) {
    const before = pts[i - 1]!;
    const y = pts[i]![1];
    const after = pts[i + 1]!;
    if ([before[1], y, after[1]].some(Number.isNaN)) continue;
    const top = y > before[1] && y >= after[1];
    const bottom = y < before[1] && y <= after[1];
    if (!top && !bottom) continue;
    const at = snap(least(top ? (t) => -f(t) : f, before[0], after[0]));
    // A leap (1/x² near 0) looks like a peak; a real one is close to its neighbours.
    if (Math.abs(f(at) - y) > Math.abs(y - before[1]) * 4 + 1e-6 || Number.isNaN(f(at))) continue;
    if (!out.some((o) => Math.abs(o.x - at) < (x1 - x0) / STEPS)) out.push({ kind: top ? "highest" : "lowest", x: at, y: snap(f(at)) });
  }
  return out;
}

export function axisCrossings(f: Fn, x0: number, x1: number): Feature[] {
  const across: Feature[] = roots(f, x0, x1).map((x) => ({ kind: "x-axis", x, y: 0 }));
  const up = x0 <= 0 && x1 >= 0 ? f(0) : NaN;
  if (Number.isNaN(up) || across.some((p) => p.x === 0)) return across;
  return [...across, { kind: "y-axis", x: 0, y: snap(up) }];
}

export function meetings(f: Fn, g: Fn, x0: number, x1: number): Feature[] {
  const pts = samples((x) => f(x) - g(x), x0, x1).filter(([, y]) => !Number.isNaN(y));
  if (pts.length > 0 && pts.every(([, y]) => Math.abs(y) < 1e-9)) return []; // the same curve twice
  return roots((x) => f(x) - g(x), x0, x1).map((x) => ({ kind: "meet", x, y: snap(f(x)) }));
}

/** 1.9999999998 is 2: numbers found by closing in are put on the round number they were heading for. */
export function snap(n: number): number {
  for (const parts of [1, 2, 4, 5, 10, 3, 100]) {
    const near = Math.round(n * parts) / parts;
    if (Math.abs(near - n) < 1e-6 * Math.max(1, Math.abs(n))) return near === 0 ? 0 : near;
  }
  return n;
}

export const FEATURE_WORDS: Record<FeatureKind, string> = {
  "x-axis": "crosses the x-axis",
  "y-axis": "crosses the y-axis",
  highest: "highest point nearby",
  lowest: "lowest point nearby",
  turn: "turns back here",
  centre: "centre",
  meet: "the curves meet",
  corner: "corner of the region",
};
