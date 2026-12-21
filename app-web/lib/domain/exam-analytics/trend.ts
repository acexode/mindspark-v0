import { buildContext } from "./context";
import { classifyChanges } from "./findings-answers";
import { rushedIds } from "./findings-time";
import type { AnalysisInput } from "./types";

/**
 * How a student's papers compare over time: a handful of plain counts per paper, worked out with the same rules
 * as the coach's findings, so "slips" here are exactly the coach's rushed wrong answers.
 */
export const TREND_MAX = 5;

export interface TrendPoint {
  sessionId: string;
  /** ISO time the paper was submitted. */
  at: string;
  /** Percent of the paper's questions right, 0–100. */
  scorePercent: number;
  /** Average seconds on each question looked at. */
  secondsPerQuestion: number;
  /** Wrong answers given in under a third of the student's usual time for the subject. */
  slips: number;
  blanks: number;
  /** Answers changed from right to wrong. */
  rightToWrong: number;
  questions: number;
}

/** One paper's numbers, or null for a paper with no timing (from before the trail), which cannot be compared. */
export function trendPoint(sessionId: string, input: AnalysisInput): TrendPoint | null {
  const ctx = buildContext(input);
  if (!ctx.hasEvents) return null;
  const looked = [...ctx.seconds.values()].filter((s) => s > 0);
  const right = ctx.order.filter((q) => input.marks[q]).length;
  return {
    sessionId,
    at: input.submittedAt,
    scorePercent: ctx.order.length ? Math.round((right / ctx.order.length) * 100) : 0,
    secondsPerQuestion: looked.length ? Math.round(looked.reduce((a, b) => a + b, 0) / looked.length) : 0,
    slips: rushedIds(ctx).size,
    blanks: ctx.order.filter((q) => !input.answers[q]).length,
    rightToWrong: classifyChanges(ctx).rightToWrong.length,
    questions: ctx.order.length,
  };
}

/** The last few comparable papers up to and including `currentId`, oldest first. */
export function trendWindow(points: readonly TrendPoint[], currentId: string): TrendPoint[] {
  const sorted = [...points].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const end = sorted.findIndex((p) => p.sessionId === currentId);
  const upto = end === -1 ? sorted : sorted.slice(0, end + 1);
  return upto.slice(-TREND_MAX);
}

export type TrendMetric = "scorePercent" | "secondsPerQuestion" | "slips" | "blanks" | "rightToWrong";

interface MetricRule {
  /** Smallest change worth a sentence. */
  min: number;
  /** True when a rise is good news. */
  upIsGood: boolean;
  phrase: (from: number, to: number) => string;
}

const per = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const METRIC_RULES: Record<TrendMetric, MetricRule> = {
  scorePercent: { min: 3, upIsGood: true, phrase: (a, b) => `your score went from ${a}% to ${b}%` },
  secondsPerQuestion: { min: 5, upIsGood: false, phrase: (a, b) => `your time per question went from ${a} to ${b} seconds` },
  slips: { min: 2, upIsGood: false, phrase: (a, b) => `rushed slips went from ${a} to ${b}` },
  blanks: { min: 2, upIsGood: false, phrase: (a, b) => `blanks went from ${a} to ${b}` },
  rightToWrong: { min: 2, upIsGood: false, phrase: (a, b) => `answers changed from right to wrong went from ${a} to ${b}` },
};

export interface TrendReading {
  /** False with a single paper: one paper is not a trend. */
  enough: boolean;
  /** One or two plain sentences on what changed between the first and the last paper in the window. */
  lines: string[];
}

/**
 * Whether a measure moved enough to mention between the first and last paper, and which way. Speed is never praised
 * on its own: a faster pace counts as worse when the score fell with it.
 */
export function metricVerdict(points: readonly TrendPoint[], metric: TrendMetric): "better" | "worse" | null {
  if (points.length < 2) return null;
  const first = points[0];
  const last = points[points.length - 1];
  const rule = METRIC_RULES[metric];
  if (Math.abs(last[metric] - first[metric]) < rule.min) return null;
  const good = last[metric] > first[metric] === rule.upIsGood;
  const scoreFell = first.scorePercent - last.scorePercent >= METRIC_RULES.scorePercent.min;
  return good && !(metric === "secondsPerQuestion" && scoreFell) ? "better" : "worse";
}

/**
 * What changed, honestly. With one paper there is nothing to compare. With two, it is "since your last paper";
 * with more, first against last. See metricVerdict for what counts as better.
 */
export function readTrend(points: readonly TrendPoint[], noun: { one: string; many: string }): TrendReading {
  if (points.length < 2) {
    return { enough: false, lines: [`One ${noun.one} is not a trend yet. After your next timed ${noun.one}, this shows whether your pace, slips and blanks are moving the right way.`] };
  }
  const first = points[0];
  const last = points[points.length - 1];
  const better: string[] = [];
  const worse: string[] = [];
  for (const metric of Object.keys(METRIC_RULES) as TrendMetric[]) {
    const verdict = metricVerdict(points, metric);
    if (verdict) (verdict === "better" ? better : worse).push(METRIC_RULES[metric].phrase(first[metric], last[metric]));
  }
  const span = points.length === 2 ? `Since your last ${noun.one}` : `Over your last ${per(points.length, noun.one, noun.many)}`;
  const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
  const join = (xs: string[]) => (xs.length === 1 ? xs[0] : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
  const lines: string[] = [];
  if (better.length > 0) lines.push(`${span}, ${join(better)}.`);
  if (worse.length > 0) lines.push(`${better.length > 0 ? "Watch this: " : `${span}, `}${join(worse)}.`);
  if (lines.length === 0) lines.push(`${span}, your pace, slips and blanks have stayed about the same.`);
  return { enough: true, lines: lines.map(cap) };
}
