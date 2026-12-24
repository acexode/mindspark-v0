import type { Gap } from "./relation";
import { snap } from "./features";

/** What an equation with x² or y² in it draws, when it is one of the shapes a school names. */
export type Shape =
  | { k: "circle"; x: number; y: number; r: number }
  | { k: "ellipse"; x: number; y: number; rx: number; ry: number }
  /** x = y² and its like: turns at (x, y) and opens to one side. */
  | { k: "sideways"; x: number; y: number; opens: "left" | "right" }
  | { k: "dot"; x: number; y: number }
  | { k: "none" };

const TRIES: Array<[number, number]> = [[2, 3], [-3, 1.5], [4.2, -2.6], [-1.7, -5.3], [7.1, 0.3], [0.9, 8.8], [-9.4, 6.2]];

/**
 * Reads A x² + B xy + C y² + D x + E y + G off the values of an equation, if that is what it is. `poly` is then the same
 * thing as plain arithmetic, far quicker to work out than the student's own words for it.
 */
export function shapeOf(F: Gap): { shape: Shape | null; poly: Gap } | null {
  const G = F(0, 0);
  const [px, mx, py, my] = [F(1, 0), F(-1, 0), F(0, 1), F(0, -1)];
  const clean = (n: number) => (Math.abs(n) < 1e-12 ? 0 : n);
  const A = clean((px + mx) / 2 - G);
  const C = clean((py + my) / 2 - G);
  const D = clean((px - mx) / 2);
  const E = clean((py - my) / 2);
  const B = clean(F(1, 1) - A - C - D - E - G);
  const poly: Gap = (x, y) => A * x * x + B * x * y + C * y * y + D * x + E * y + G;
  for (const [x, y] of TRIES) {
    const v = F(x, y);
    if (!(Math.abs(v - poly(x, y)) <= 1e-8 * Math.max(1, Math.abs(v)))) return null;
  }
  return { poly, shape: name(A, B, C, D, E, G) };
}

function name(A: number, B: number, C: number, D: number, E: number, G: number): Shape | null {
  if (!A && !B && !C && !D && !E) return { k: "none" };
  if (B) return null;
  if (A * C > 0) {
    const x = snap(-D / (2 * A));
    const y = snap(-E / (2 * C));
    const left = A * x * x + C * y * y - G;
    const [a2, b2] = [left / A, left / C];
    if (Math.abs(a2) < 1e-10) return { k: "dot", x, y };
    if (a2 < 0) return { k: "none" };
    return Math.abs(A - C) < 1e-9 * Math.abs(A) ? { k: "circle", x, y, r: snap(Math.sqrt(a2)) } : { k: "ellipse", x, y, rx: snap(Math.sqrt(a2)), ry: snap(Math.sqrt(b2)) };
  }
  if (!A && C && D) {
    const y = -E / (2 * C);
    return { k: "sideways", x: snap(-(C * y * y + E * y + G) / D), y: snap(y), opens: C * D < 0 ? "right" : "left" };
  }
  // x² = −4, or y² = −4.
  if (!C && !E && A && D * D - 4 * A * G < 0) return { k: "none" };
  if (!A && !D && C && E * E - 4 * C * G < 0) return { k: "none" };
  return null;
}
