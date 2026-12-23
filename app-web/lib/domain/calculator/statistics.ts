import { entryValue } from "./entry";
import { int, minus, over, plus, power, root, times } from "./operate";
import type { Value } from "./types";

/** One number of the data, and how many times it comes. */
export interface Datum {
  id: number;
  value: Value;
  count: number;
}
export const MAX_DATA = 200;
const MAX_COUNT = 100_000;

/** "12" is 12 once; "12×5" is 12 five times, as in a frequency table. Null when it is not a number yet. */
export function readDatum(text: string): Omit<Datum, "id"> | null {
  const [number = "", times_] = text.split("×");
  const value = entryValue(number);
  if (!value) return null;
  if (times_ === undefined) return { value, count: 1 };
  const count = Number(times_);
  return /^\d+$/.test(times_) && count >= 1 && count <= MAX_COUNT ? { value, count } : null;
}

export interface Summary {
  n: number;
  sum: Value;
  mean: Value;
  median: Value;
  /** Empty when every number comes equally often. */
  modes: Value[];
  range: Value;
  /** Divided by n, as in WAEC and NECO. */
  variance: Value;
  deviation: Value;
  /** Divided by n − 1. Null for a single number. */
  sampleDeviation: Value | null;
}

export function summarise(data: Datum[]): Summary | null {
  if (!data.length) return null;
  const sorted = [...data].sort((a, b) => a.value.n - b.value.n);
  const n = data.reduce((sum, d) => sum + d.count, 0);
  const add = (of: (d: Datum) => Value) => data.reduce((sum, d) => plus(sum, times(of(d), int(d.count))), int(0));
  const sum = add((d) => d.value);
  const mean = over(sum, int(n));
  const at = (place: number): Value => {
    let passed = 0;
    for (const d of sorted) {
      passed += d.count;
      if (passed > place) return d.value;
    }
    return sorted[sorted.length - 1]!.value;
  };
  const median = n % 2 ? at((n - 1) / 2) : over(plus(at(n / 2 - 1), at(n / 2)), int(2));

  const often = new Map<number, { value: Value; count: number }>();
  for (const d of data) often.set(d.value.n, { value: d.value, count: (often.get(d.value.n)?.count ?? 0) + d.count });
  const most = Math.max(...[...often.values()].map((d) => d.count));
  const top = [...often.values()].filter((d) => d.count === most).sort((a, b) => a.value.n - b.value.n);
  const modes = top.length === often.size && often.size > 1 ? [] : top.map((d) => d.value);

  const squares = add((d) => power(minus(d.value, mean), int(2)));
  const variance = over(squares, int(n));
  return {
    n,
    sum,
    mean,
    median,
    modes,
    range: minus(sorted[sorted.length - 1]!.value, sorted[0]!.value),
    variance,
    deviation: root(int(2), variance),
    sampleDeviation: n > 1 ? root(int(2), over(squares, int(n - 1))) : null,
  };
}
