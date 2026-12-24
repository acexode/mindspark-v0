import { contour, type Contour, type Window } from "./contour";
import { sample } from "./curve";
import { isLess, type Graph } from "./relation";

/** A graph worked out for a window of `w` by `h` pixels: its line, and what an inequality covers. */
export interface Drawn {
  /** The curve or edge, in runs of x, y pairs. */
  lines: number[][];
  /** For an inequality, closed outlines of where it is true, to fill by the even-odd rule. */
  areas: number[][];
}

/** Pixels to a square when following a curve that is not y = something. Small enough that its pieces look round. */
const CELL = 7;
const kept = new WeakMap<Graph, { win: Window; cx: number; cy: number; made: Contour }>();

/**
 * Follows F(x, y) = 0 a little beyond the window and keeps it, so moving the paper only redraws; it is followed again when
 * the window leaves what was kept, or has been zoomed enough to show the pieces.
 */
function followed(g: Extract<Graph, { k: "both" }>, win: Window, w: number, h: number): Contour {
  const [cx, cy] = [((win.x1 - win.x0) / w) * CELL, ((win.y1 - win.y0) / h) * CELL];
  const old = kept.get(g);
  const fits = old && old.win.x0 <= win.x0 && old.win.x1 >= win.x1 && old.win.y0 <= win.y0 && old.win.y1 >= win.y1;
  if (fits && old.cx < cx * 1.5 && old.cx > cx / 3 && old.cy < cy * 1.5 && old.cy > cy / 3) return old.made;
  const [mx, my] = [(win.x1 - win.x0) * 0.4, (win.y1 - win.y0) * 0.4];
  const wide = { x0: win.x0 - mx, x1: win.x1 + mx, y0: win.y0 - my, y1: win.y1 + my };
  const F = g.op && !isLess(g.op) ? (x: number, y: number) => -g.F(x, y) : g.F;
  const made = contour(F, wide, (wide.x1 - wide.x0) / cx, (wide.y1 - wide.y0) / cy);
  kept.set(g, { win: wide, cx, cy, made });
  return made;
}

export function drawGraph(g: Graph, win: Window, w: number, h: number): Drawn {
  const { x0, x1, y0, y1 } = win;
  const tall = y1 - y0;
  if (g.k === "up") {
    const far = g.op && isLess(g.op) ? Math.min(x0, g.at) - (x1 - x0) : Math.max(x1, g.at) + (x1 - x0);
    return { lines: [[g.at, y0, g.at, y1]], areas: g.op ? [[g.at, y0 - tall, g.at, y1 + tall, far, y1 + tall, far, y0 - tall]] : [] };
  }
  if (g.k === "both") {
    const { lines, areas } = followed(g, win, w, h);
    return { lines, areas: g.op ? areas : [] };
  }
  const lines = sample(g.f, x0, x1, Math.min(1400, Math.ceil(w / 1.5)), y0, y1);
  if (!g.op) return { lines, areas: [] };
  const shut = isLess(g.op) ? y0 - tall * 5 : y1 + tall * 5;
  return { lines, areas: lines.map((run) => [...run, run[run.length - 2]!, shut, run[0]!, shut]) };
}

/** Length along y = f(x) from the y-axis to x, in pixels: where a dashed line's dashes should have got to, so they stay put as the paper moves. */
export function lengthTo(f: (x: number) => number, x: number, sx: number, sy: number): number {
  const steps = 240;
  let length = 0;
  let last = f(0);
  for (let i = 1; i <= steps; i += 1) {
    const y = f((x * i) / steps);
    const piece = Math.hypot((x / steps) * sx, (y - last) * sy);
    if (Number.isFinite(piece)) length += piece;
    last = y;
  }
  return x < 0 ? -length : length;
}
