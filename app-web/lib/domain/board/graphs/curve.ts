import type { MathJson } from "@/lib/domain/maths-workspace/engine";
import { evaluate } from "@/lib/domain/maths-workspace/evaluate";
import { isStraight, relate, type Graph, type Op } from "./relation";

/**
 * A curve ready to plot. The reading (LaTeX to a tree) is done once on the server; working it out is ours, in the
 * browser, from the tree, so dragging and zooming never wait and nothing is ever run as code.
 */
export type ReadCurve =
  /** y = f(x) */
  | { form: "y"; of: MathJson; trig?: true; op?: Op }
  /** An equation with y in it but not alone, like 2x + 3y = 6 or x² + y² = 25: worked out from the gap between its sides. */
  | { form: "mixed"; left: MathJson; right: MathJson; trig?: true; op?: Op }
  /** x = c, an upright line. */
  | { form: "x"; at: number; op?: Op };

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

/** The graph a reading stands for. Null only for a reading that should never have been accepted. */
export function graphOf(curve: ReadCurve, degrees = false): Graph | null {
  if (curve.form === "x") return { k: "up", at: curve.at, op: curve.op };
  const tidy = degrees && curve.trig ? inDegrees : (j: MathJson) => j;
  if (curve.form === "y") {
    const of = tidy(curve.of);
    const f: Fn = (x) => finite(evaluate(of, { x }));
    return { k: "fn", f, straight: isStraight(f), op: curve.op };
  }
  const left = tidy(curve.left);
  const right = tidy(curve.right);
  const graph = relate((x, y) => evaluate(left, { x, y }) - evaluate(right, { x, y }), curve.op);
  return "problem" in graph ? null : graph;
}

/** y as a function of x, or null when the graph is not one. NaN where there is no value. */
export function functionOf(curve: ReadCurve, degrees = false): Fn | null {
  const graph = graphOf(curve, degrees);
  return graph?.k === "fn" ? graph.f : null;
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
