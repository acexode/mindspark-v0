import type { MathJson } from "@/lib/domain/maths-workspace/engine";
import { evaluate } from "@/lib/domain/maths-workspace/evaluate";

/**
 * A curve ready to plot. The reading (LaTeX to a tree) is done once on the server; working it out is ours, in the
 * browser, from the tree, so dragging and zooming never wait and nothing is ever run as code.
 */
export type ReadCurve =
  /** y = f(x) */
  | { form: "y"; of: MathJson; trig?: true }
  /** An equation with y in it but not alone, like 2x + 3y = 6: straight-line in y, so y can be found for each x. */
  | { form: "mixed"; left: MathJson; right: MathJson; trig?: true }
  /** x = c, an upright line. */
  | { form: "x"; at: number };

export type Fn = (x: number) => number;

const TRIG = new Set(["Sin", "Cos", "Tan"]);

export function usesTrig(json: MathJson): boolean {
  return Array.isArray(json) && (TRIG.has(json[0] as string) || json.some(usesTrig));
}

/** The same tree with every angle taken in degrees. */
function inDegrees(json: MathJson): MathJson {
  if (!Array.isArray(json)) return json;
  const [head, ...rest] = json;
  const parts = rest.map(inDegrees);
  return TRIG.has(head as string) ? [head!, ["Multiply", Math.PI / 180, parts[0]!]] : [head!, ...parts];
}

/** y as a function of x, or null for an upright line. NaN where there is no value. */
export function functionOf(curve: ReadCurve, degrees = false): Fn | null {
  if (curve.form === "x") return null;
  const tidy = degrees && curve.trig ? inDegrees : (j: MathJson) => j;
  if (curve.form === "y") {
    const of = tidy(curve.of);
    return (x) => finite(evaluate(of, { x }));
  }
  const left = tidy(curve.left);
  const right = tidy(curve.right);
  const gap = (x: number, y: number) => evaluate(left, { x, y }) - evaluate(right, { x, y });
  return (x) => {
    const at0 = gap(x, 0);
    const slope = gap(x, 1) - at0;
    return Math.abs(slope) < 1e-12 ? NaN : finite(-at0 / slope);
  };
}

const finite = (n: number) => (Number.isFinite(n) ? n : NaN);

/**
 * The curve as runs of points across a window, broken where it has no value or leaps (tan at 90°, 1/x at 0). Flat
 * x, y pairs in graph units.
 */
export function sample(fn: Fn, x0: number, x1: number, count: number, yMin: number, yMax: number): number[][] {
  const runs: number[][] = [];
  let run: number[] = [];
  const height = yMax - yMin;
  const end = () => {
    if (run.length >= 4) runs.push(run);
    run = [];
  };
  let lastY = NaN;
  for (let i = 0; i <= count; i += 1) {
    const x = x0 + ((x1 - x0) * i) / count;
    const y = fn(x);
    if (Number.isNaN(y)) end();
    else {
      // From far above to far below in one step: check halfway, where a real curve would be in between.
      if (!Number.isNaN(lastY) && Math.abs(y - lastY) > height && (y > yMax || y < yMin) && (lastY > yMax || lastY < yMin) && Math.sign(y - yMin) !== Math.sign(lastY - yMin)) end();
      run.push(x, Math.max(yMin - height * 4, Math.min(yMax + height * 4, y)));
    }
    lastY = y;
  }
  end();
  return runs;
}
