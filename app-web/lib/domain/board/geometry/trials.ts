import { mulberry32 } from "@/lib/domain/simulations/random";
import { evaluate } from "./evaluate";
import type { GeoObject, ObjectId, Shapes } from "./types";

/**
 * Moving everything that is free to move and looking again. A construction keeps its facts however its points move;
 * a drawing made by eye only had them where it was drawn. Moves are seeded, so the same drawing always gets the
 * same verdict.
 */
export interface Trial {
  objects: GeoObject[];
  shapes: Shapes;
}

/** Big moves first; small ones too, for a drawing that comes apart (arcs that no longer meet) under a big one. */
const SIZES = [0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.04, 0.04, 0.04, 0.04, 0.04, 0.04];

export function makeTrials(objects: readonly GeoObject[], seed = 11): Trial[] {
  const span = sizeOf(objects);
  const next = mulberry32(seed);
  const wobble = (size: number) => {
    // Never a tiny move: at least half the size, either way.
    const amount = (0.5 + next() * 0.5) * size;
    return next() < 0.5 ? -amount : amount;
  };
  return SIZES.map((share) => {
    const moved = objects.map((o): GeoObject => {
      if (o.k === "point") return { ...o, x: o.x + wobble(span * share), y: o.y + wobble(span * share) };
      if (o.k === "on") return { ...o, t: o.t + wobble(share * Math.min(span, 3)) };
      return o;
    });
    return { objects: moved, shapes: evaluate(moved) };
  });
}

/** The larger side of the box round the free points, at least 2 cm. */
function sizeOf(objects: readonly GeoObject[]): number {
  const free = objects.filter((o) => o.k === "point");
  if (free.length < 2) return 4;
  const xs = free.map((o) => o.x);
  const ys = free.map((o) => o.y);
  return Math.max(2, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
}

/** Where the movable points go in one trial, for the screen to act the move out. */
export type Move = Record<ObjectId, { x: number; y: number } | { t: number }>;

export function moveOf(trial: Trial): Move {
  const move: Move = {};
  for (const o of trial.objects) {
    if (o.k === "point") move[o.id] = { x: o.x, y: o.y };
    if (o.k === "on") move[o.id] = { t: o.t };
  }
  return move;
}

/** The drawing part of the way (0 to 1) through a move. */
export function duringMove(objects: readonly GeoObject[], move: Move, share: number): GeoObject[] {
  const mix = (a: number, b: number) => a + (b - a) * share;
  return objects.map((o) => {
    const to = move[o.id];
    if (!to) return o;
    if (o.k === "point" && "x" in to) return { ...o, x: mix(o.x, to.x), y: mix(o.y, to.y) };
    if (o.k === "on" && "t" in to) return { ...o, t: mix(o.t, to.t) };
    return o;
  });
}
