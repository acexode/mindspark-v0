import { daysBetween } from "./evidence";
import type { LineStats, Prediction, Range, SubjectPrediction } from "./types";

export interface PredictionLine {
  lineId: string;
  subjectId: string;
  title: string;
  weight: number;
}

const SOURCE_WEIGHT = { m: 1, d: 1, p: 0.6 } as const;
/** Evidence older than this counts half. */
const STALE_AFTER_DAYS = 42;
/** Before any evidence we assume 40%: a little above guessing on four options. */
const PRIOR_MEAN = 0.4;
const PRIOR_STRENGTH = 5;
/** How strongly a line with little evidence leans on the subject's overall accuracy. */
const LINE_SHRINK = 4;
const Z80 = 1.2816;

/**
 * Predicted score per subject and in total, as a range. Accuracy is estimated per syllabus line,
 * pulled toward the subject's overall accuracy when a line has little evidence, and weighted by
 * how often the line comes up. Lines a student has never touched widen the range.
 */
export function predict(subjectIds: string[], lines: PredictionLine[], stats: LineStats, today: string): Prediction {
  const subjects = subjectIds.map((subjectId) => predictSubject(subjectId, lines.filter((l) => l.subjectId === subjectId), stats, today));

  const total: Range = {
    low: subjects.reduce((n, s) => n + s.low, 0),
    mid: subjects.reduce((n, s) => n + s.mid, 0),
    high: subjects.reduce((n, s) => n + s.high, 0),
  };

  return { subjects, total, reason: explain(subjects, lines, stats, today) };
}

function weighted(stats: LineStats, lineId: string, today: string): { s: number; n: number; count: number } {
  let s = 0;
  let n = 0;
  const recent = stats[lineId]?.recent ?? [];
  for (const [correct, date, source] of recent) {
    const w = SOURCE_WEIGHT[source] * (daysBetween(date, today) > STALE_AFTER_DAYS ? 0.5 : 1);
    s += w * correct;
    n += w;
  }
  return { s, n, count: recent.length };
}

function predictSubject(subjectId: string, lines: PredictionLine[], stats: LineStats, today: string): SubjectPrediction {
  const perLine = lines.map((line) => ({ line, ...weighted(stats, line.lineId, today) }));
  const S = perLine.reduce((n, l) => n + l.s, 0);
  const N = perLine.reduce((n, l) => n + l.n, 0);
  const evidence = perLine.reduce((n, l) => n + l.count, 0);
  const pooled = (PRIOR_MEAN * PRIOR_STRENGTH + S) / (PRIOR_STRENGTH + N);

  const totalWeight = lines.reduce((n, l) => n + l.weight, 0) || 1;
  let mean = 0;
  let uncovered = 0;
  for (const { line, s, n } of perLine) {
    mean += (line.weight / totalWeight) * ((LINE_SHRINK * pooled + s) / (LINE_SHRINK + n));
    if (n === 0) uncovered += line.weight / totalWeight;
  }
  if (lines.length === 0) mean = pooled;

  const sd = Math.sqrt((mean * (1 - mean)) / (PRIOR_STRENGTH + N + 1)) * (1 + uncovered);
  const clamp = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 100);
  return { subjectId, low: clamp(mean - Z80 * sd), mid: clamp(mean), high: clamp(mean + Z80 * sd), evidence };
}

function explain(subjects: SubjectPrediction[], lines: PredictionLine[], stats: LineStats, today: string): string {
  const evidence = subjects.reduce((n, s) => n + s.evidence, 0);
  if (evidence === 0) return "No answers yet. Take the diagnostic to get your first estimate.";

  const mocks = Object.values(stats).reduce((n, s) => n + s.recent.filter(([, , src]) => src === "m").length, 0);
  const weakest = lines
    .map((line) => {
      const { s, n } = weighted(stats, line.lineId, today);
      return { line, acc: n > 0 ? s / n : null, n };
    })
    .filter((l) => l.acc !== null && l.n >= 3)
    .sort((a, b) => a.acc! - b.acc! || b.line.weight - a.line.weight)
    .slice(0, 2)
    .map((l) => l.line.title);

  const base = `Based on ${evidence} answer${evidence === 1 ? "" : "s"}${mocks > 0 ? `, ${mocks} of them in mocks` : ""}.`;
  return weakest.length > 0 ? `${base} ${weakest.join(" and ")} pull${weakest.length === 1 ? "s" : ""} your score down most.` : base;
}

/** "12 more correct answers": how far a subject is from its target, in questions on the real paper. */
export function questionsToTarget(mid: number, target: number, questionCount: number): number {
  return Math.max(0, Math.ceil(((target - mid) / 100) * questionCount));
}
