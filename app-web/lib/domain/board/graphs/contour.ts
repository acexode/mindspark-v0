import type { Gap } from "./relation";

/** The window a graph is drawn in, in graph units. */
export interface Window {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/**
 * Where F(x, y) is below 0, as closed outlines, and the parts of them that are the curve F = 0 itself (the rest run along
 * the window's edge, or where F stops having a value). Marching squares, with every crossing then closed in on, so the
 * points lie on the curve and not just near it.
 */
export interface Contour {
  /** Closed outlines to fill by the even-odd rule: flat x, y pairs. */
  areas: number[][];
  /** The curve, in runs. A closed one ends where it began. */
  lines: number[][];
}

/** Squares to a block. A whole block is skipped when the curve cannot be in it, which is most of them. */
const BLOCK = 4;

export function contour(F: Gap, win: Window, across: number, down: number): Contour {
  const nx = Math.max(1, Math.ceil(across / BLOCK)) * BLOCK;
  const ny = Math.max(1, Math.ceil(down / BLOCK)) * BLOCK;
  const [dx, dy] = [(win.x1 - win.x0) / nx, (win.y1 - win.y0) / ny];
  const X = (i: number) => win.x0 + dx * i;
  const Y = (j: number) => win.y0 + dy * j;
  const v = gridOf(F, nx, ny, X, Y);

  // Cells go from −1 to nx, so that the window's own edge closes every outline.
  const W = nx + 3;
  const inside = (i: number, j: number) => i >= 0 && j >= 0 && i <= nx && j <= ny && v[j * (nx + 1) + i]! < 0;
  const flat = (i: number, j: number) => ((j + 1) * W + i + 1) * 2;
  const next = new Map<number, number>();
  for (let j = -1; j <= ny; j += 1) {
    for (let i = -1; i <= nx; i += 1) {
      const [a, b, c, d] = [inside(i, j), inside(i + 1, j), inside(i + 1, j + 1), inside(i, j + 1)];
      const n = Number(a) + Number(b) + Number(c) + Number(d);
      if (n === 0 || n === 4) continue;
      const [bottom, right, top, left] = [flat(i, j), flat(i + 1, j) + 1, flat(i, j + 1), flat(i, j) + 1];
      // Each piece runs from where the outline leaves the area to where it comes back in, area on its left.
      if (n === 2 && a === c) {
        // Two corners across from each other: the middle says whether the area runs between them or is in two parts.
        const joined = F(X(i + 0.5), Y(j + 0.5)) < 0;
        const [one, other] = a ? [bottom, top] : [right, left];
        const after = a ? [right, left] : [top, bottom];
        const before = a ? [left, right] : [bottom, top];
        next.set(one, (joined ? after : before)[0]!).set(other, (joined ? after : before)[1]!);
        continue;
      }
      const out = a && !b ? bottom : b && !c ? right : c && !d ? top : left;
      const back = !a && b ? bottom : !b && c ? right : !c && d ? top : left;
      next.set(out, back);
    }
  }

  const crossing = (key: number): [number, number, boolean] => {
    const at = key >> 1;
    const [i, j] = [(at % W) - 1, Math.floor(at / W) - 1];
    const [i2, j2] = key & 1 ? [i, j + 1] : [i + 1, j];
    const first = inside(i, j);
    const [pi, pj, qi, qj] = first ? [i, j, i2, j2] : [i2, j2, i, j];
    if (qi < 0 || qj < 0 || qi > nx || qj > ny) return [X(pi), Y(pj), false];
    return closeIn(F, X(pi), Y(pj), X(qi), Y(qj));
  };

  const areas: number[][] = [];
  const lines: number[][] = [];
  while (next.size) {
    const start = next.keys().next().value!;
    const loop: Array<[number, number, boolean]> = [];
    let key: number | undefined = start;
    while (key !== undefined && next.has(key)) {
      const to: number = next.get(key)!;
      next.delete(key);
      loop.push(crossing(key));
      key = to;
    }
    areas.push(loop.flatMap(([x, y]) => [x, y]));
    lines.push(...runsOf(loop));
  }
  return { areas, lines };
}

/** Values of F at every corner that matters. Blocks the curve cannot reach are filled with their middle's value. */
function gridOf(F: Gap, nx: number, ny: number, X: (i: number) => number, Y: (j: number) => number): Float64Array {
  const w = nx + 1;
  const v = new Float64Array(w * (ny + 1));
  const known = new Uint8Array(v.length);
  const value = (i: number, j: number) => {
    const k = j * w + i;
    if (!known[k]) {
      known[k] = 1;
      v[k] = F(X(i), Y(j));
    }
    return v[k]!;
  };
  const near: Array<[number, number]> = [];
  for (let j = 0; j < ny; j += BLOCK) {
    for (let i = 0; i < nx; i += BLOCK) {
      const corners = [value(i, j), value(i + BLOCK, j), value(i + BLOCK, j + BLOCK), value(i, j + BLOCK)];
      const middle = value(i + BLOCK / 2, j + BLOCK / 2);
      const swing = Math.max(...corners.map((c) => Math.abs(c - middle)));
      const gone = Number.isNaN(middle) && corners.every(Number.isNaN);
      if (!gone && !(Math.abs(middle) > swing * 1.6)) {
        near.push([i, j]);
        continue;
      }
      for (let q = j; q <= j + BLOCK; q += 1) for (let p = i; p <= i + BLOCK; p += 1) if (!known[q * w + p]) v[q * w + p] = middle;
    }
  }
  for (const [i, j] of near) for (let q = j; q <= j + BLOCK; q += 1) for (let p = i; p <= i + BLOCK; p += 1) value(p, q);
  return v;
}

/** The place between a point inside the area and one outside it where the edge is, and whether F really is 0 there. */
function closeIn(F: Gap, ax: number, ay: number, bx: number, by: number): [number, number, boolean] {
  let [low, high] = [0, 1];
  let [fa, fb] = [F(ax, ay), F(bx, by)];
  const first = Math.min(Math.abs(fa), Number.isNaN(fb) ? Infinity : Math.abs(fb));
  const at = (t: number) => F(ax + (bx - ax) * t, ay + (by - ay) * t);
  let kept = 0;
  let t = 0.5;
  for (let n = 0; n < 24; n += 1) {
    t = Number.isFinite(fa) && Number.isFinite(fb) && fa !== fb ? low + ((high - low) * fa) / (fa - fb) : (low + high) / 2;
    const f = at(t);
    if (Math.abs(f) <= first * 1e-9) return [ax + (bx - ax) * t, ay + (by - ay) * t, true];
    if (f < 0) {
      low = t;
      fa = f;
      // The same end twice running: halve the other's weight, or it creeps.
      if (kept === -1) fb /= 2;
      kept = -1;
    } else {
      high = t;
      fb = f;
      if (kept === 1) fa /= 2;
      kept = 1;
    }
    if (high - low < 1e-7) break;
  }
  const end = Math.abs(at(t));
  return [ax + (bx - ax) * t, ay + (by - ay) * t, end <= first * 1e-3 || end < 1e-9];
}

function runsOf(loop: Array<[number, number, boolean]>): number[][] {
  const from = loop.findIndex((p) => !p[2]);
  if (from < 0) return [[...loop, loop[0]!].flatMap(([x, y]) => [x, y])];
  const runs: number[][] = [];
  let run: number[] = [];
  for (let n = 1; n <= loop.length; n += 1) {
    const [x, y, on] = loop[(from + n) % loop.length]!;
    if (on) run.push(x, y);
    else {
      if (run.length >= 4) runs.push(run);
      run = [];
    }
  }
  return runs;
}
