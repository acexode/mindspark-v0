export type Fn = (x: number) => number;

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
