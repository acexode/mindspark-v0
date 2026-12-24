import { plainNumber } from "./classify";
import { endsOf, type Span } from "./spans";

/** A number line for an answer: a stretch of whole numbers round its ends, and what is on it in words. */
export interface NumberLine {
  from: number;
  to: number;
  /** Where the marks go; the ends themselves are labelled even when they fall between marks. */
  marks: number[];
  ends: Array<{ at: number; label: string; filled: boolean }>;
  /** Stretches to draw thick. `null` runs off that side with an arrow. */
  spans: Array<{ from: number | null; to: number | null }>;
  words: string;
}

const STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];

export function numberLine(spans: readonly Span[]): NumberLine {
  const ends = endsOf(spans);
  const [low, high] = [Math.min(...ends, 0), Math.max(...ends, 0)];
  const near = ends.length ? [Math.min(...ends), Math.max(...ends)] : [0, 0];
  // Zero is worth showing when it is close by; far away it would squash everything else.
  const [a, b] = high - low <= 12 ? [low, high] : [near[0]!, near[1]!];
  const step = STEPS.find((s) => (b - a) / s <= 8) ?? 5000;
  const from = (Math.floor(a / step) - 2) * step;
  const to = (Math.ceil(b / step) + 2) * step;
  const marks = Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);
  const circles = spans.flatMap((s) => [
    ...(s.from === null ? [] : [{ at: s.from, label: plainNumber(s.from), filled: s.fromIn }]),
    ...(s.to === null || s.to === s.from ? [] : [{ at: s.to, label: plainNumber(s.to), filled: s.toIn }]),
  ]);
  return { from, to, marks, ends: circles, spans: spans.map((s) => ({ from: s.from, to: s.to })), words: `Number line: ${spans.map(spanWords).join(", and ")}.` };
}

const circle = (n: number, filled: boolean) => `${filled ? "a filled" : "an open"} circle at ${plainNumber(n)}`;

function spanWords(s: Span): string {
  if (s.from === null && s.to === null) return "every number";
  if (s.from === null) return `${circle(s.to!, s.toIn)}, with everything to its left`;
  if (s.to === null) return `${circle(s.from, s.fromIn)}, with everything to its right`;
  if (s.from === s.to) return circle(s.from, true);
  return `${circle(s.from, s.fromIn)} and ${circle(s.to, s.toIn)}, with everything between them`;
}
