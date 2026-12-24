import { sameNumber } from "./evaluate";

/**
 * A set of numbers as stretches of the number line, in order and never touching: what an inequality says the unknown
 * can be. A missing end runs on for ever. `[]` is no number at all; one stretch with no ends is every number.
 */
export interface Span {
  from: number | null;
  to: number | null;
  /** The end itself belongs to the set (a filled circle). */
  fromIn: boolean;
  toIn: boolean;
}

/** Works a set out from its possible ends, by asking about each of them and about one number in every gap between. */
export function spansFrom(ends: readonly number[], holds: (x: number) => boolean): Span[] {
  const at = [...ends].sort((a, b) => a - b).filter((x, i, all) => i === 0 || !sameNumber(x, all[i - 1]!, 1e-6));
  if (at.length === 0) return holds(0.37) ? [{ from: null, to: null, fromIn: false, toIn: false }] : [];
  const spans: Span[] = [];
  let open: Span | null = holds(at[0]! - 1.37) ? { from: null, to: null, fromIn: false, toIn: false } : null;
  at.forEach((x, i) => {
    const here = holds(x);
    const after = holds(i + 1 < at.length ? (x + at[i + 1]!) / 2 : x + 1.37);
    if (open && !(here && after)) {
      spans.push({ ...open, to: x, toIn: here });
      open = after ? { from: x, to: null, fromIn: here, toIn: false } : null;
    } else if (!open && after) open = { from: x, to: null, fromIn: here, toIn: false };
    else if (!open && here) spans.push({ from: x, to: x, fromIn: true, toIn: true });
  });
  if (open) spans.push(open);
  return spans;
}

const sameEnd = (a: number | null, b: number | null) => (a === null || b === null ? a === b : sameNumber(a, b, 1e-6));

export function sameSpans(a: readonly Span[], b: readonly Span[]): boolean {
  return a.length === b.length && a.every((s, i) => sameEnd(s.from, b[i]!.from) && sameEnd(s.to, b[i]!.to) && s.fromIn === b[i]!.fromIn && s.toIn === b[i]!.toIn);
}

/** The numbers where the set starts and stops. */
export const endsOf = (spans: readonly Span[]): number[] => [...new Set(spans.flatMap((s) => [s.from, s.to]).filter((x) => x !== null))];

export function sameEnds(a: readonly Span[], b: readonly Span[]): boolean {
  const [x, y] = [endsOf(a), endsOf(b)];
  return x.length === y.length && x.every((v, i) => sameNumber(v, y[i]!, 1e-6));
}
