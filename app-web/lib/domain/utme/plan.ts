import type { PacingDrill } from "@/lib/domain/exam-analytics/pacing";
import { apportion, seededRng, shuffled } from "./random";
import type { FocusLine, LineStats, Phase, QuestionRef, SubjectTarget } from "./types";

export interface PlanLine {
  lineId: string;
  subjectId: string;
  title: string;
  weight: number;
}

export interface PlanInput {
  today: string;
  phase: Phase;
  targets: SubjectTarget[];
  lines: PlanLine[];
  stats: LineStats;
  /** Mock-eligible questions per line. */
  pool: Record<string, QuestionRef[]>;
  answered: ReadonlySet<string>;
  /** Question ids due for review today, oldest first. */
  reviewDue: string[];
  minutes: number;
  /** The timed drill the latest mock calls for (see exam-analytics/pacing), if its pacing went wrong. */
  drill?: PacingDrill | null;
}

export type PlanFocus = FocusLine;

export interface DailySet {
  questionIds: string[];
  reviewCount: number;
  focus: PlanFocus[];
  /** Offered as one item of the day, beside the questions; its minutes come out of the day's time. */
  drill?: PacingDrill;
}

/** About 40 seconds to answer plus time to read the explanation. */
const SECONDS_PER_QUESTION = 75;
const REVIEW_SHARE = 0.3;
const LINES_PER_BAND = 4;
const BAND_SHARE: Record<Phase, { easy: number; hard: number }> = {
  1: { easy: 0.85, hard: 0.15 },
  2: { easy: 0.3, hard: 0.7 },
  3: { easy: 0.5, hard: 0.5 },
};

export function questionsForMinutes(minutes: number): number {
  return Math.max(10, Math.min(60, Math.round((minutes * 60) / SECONDS_PER_QUESTION)));
}

/** Accuracy on a line, pulled toward 40% while there is little evidence. */
export function lineAccuracy(stats: LineStats, lineId: string): number {
  const s = stats[lineId];
  return ((s?.correct ?? 0) + 1.6) / ((s?.attempts ?? 0) + 4);
}

/**
 * Marks per hour of effort on a line: how often it comes up, times the gap between where the
 * student is and where the subject target needs them, divided by how hard its questions are.
 */
export function lineScore(line: PlanLine, meanWeight: number, target: number, stats: LineStats, pool: QuestionRef[]): number {
  const gap = Math.max(0.02, target / 100 - lineAccuracy(stats, line.lineId));
  const avgDifficulty = pool.length > 0 ? pool.reduce((n, q) => n + q.difficulty, 0) / pool.length : 2;
  const effort = 0.8 + 0.25 * (avgDifficulty - 1);
  return ((line.weight / (meanWeight || 1)) * gap) / effort;
}

/**
 * Today's set. Due reviews take up to 30%; the rest goes to the highest-scoring lines in the
 * subjects this phase is about. Advisory: the student can always choose something else.
 */
export function buildDailySet(input: PlanInput): DailySet {
  const drill = input.drill ?? undefined;
  // A drill already done today takes no more of the day's time.
  const total = questionsForMinutes(Math.max(0, input.minutes - (drill && !drill.doneToday ? drill.minutes : 0)));
  const reviews = input.reviewDue.slice(0, Math.floor(total * REVIEW_SHARE));
  const fresh = total - reviews.length;
  const rng = seededRng(input.today);
  const targetOf = (subjectId: string) => input.targets.find((t) => t.subjectId === subjectId);
  const meanWeight = input.lines.reduce((n, l) => n + l.weight, 0) / (input.lines.length || 1);

  const bandQuota = apportion(BAND_SHARE[input.phase], fresh);
  const focus: PlanFocus[] = [];
  const picked: string[] = [];
  const used = new Set(reviews);

  for (const band of ["easy", "hard"] as const) {
    const quota = bandQuota[band] ?? 0;
    if (quota === 0) continue;
    const ranked = input.lines
      .filter((l) => targetOf(l.subjectId)?.band === band && (input.pool[l.lineId]?.length ?? 0) > 0)
      .map((l) => ({ l, score: lineScore(l, meanWeight, targetOf(l.subjectId)!.target, input.stats, input.pool[l.lineId]) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, LINES_PER_BAND);
    const share = apportion(Object.fromEntries(ranked.map((r) => [r.l.lineId, r.score])), quota);

    for (const { l } of ranked) {
      const want = share[l.lineId] ?? 0;
      if (want === 0) continue;
      const gentle = input.phase === 2 && band === "hard";
      const ids = pickFromLine(input.pool[l.lineId], want, input.answered, used, gentle, rng);
      ids.forEach((id) => used.add(id));
      picked.push(...ids);
      if (ids.length > 0) focus.push(describe(l, ids.length, input.stats, band, meanWeight));
    }
  }

  return { questionIds: [...reviews, ...shuffled(picked, rng)], reviewCount: reviews.length, focus, ...(drill ? { drill } : {}) };
}

function pickFromLine(pool: QuestionRef[], n: number, answered: ReadonlySet<string>, used: Set<string>, gentle: boolean, rng: () => number): string[] {
  return shuffled(pool.filter((q) => !used.has(q.id)), rng)
    .sort((a, b) => Number(answered.has(a.id)) - Number(answered.has(b.id)) || (gentle ? a.difficulty - b.difficulty : 0))
    .slice(0, n)
    .map((q) => q.id);
}

function describe(line: PlanLine, count: number, stats: LineStats, band: "easy" | "hard", meanWeight: number): PlanFocus {
  const s = stats[line.lineId];
  const accuracy = s && s.attempts > 0 ? Math.round((s.correct / s.attempts) * 100) : null;
  const common = line.weight >= meanWeight * 1.3 ? "Comes up often in the exam" : "Regular exam topic";
  const where =
    accuracy === null
      ? "you have not tried it yet"
      : s!.attempts < 5
        ? `${s!.correct} of ${s!.attempts} right so far`
        : `you get ${accuracy}% right`;
  const why = band === "easy" ? "quick marks in a strong subject" : "simpler marks in a harder subject";
  return { lineId: line.lineId, subjectId: line.subjectId, title: line.title, count, accuracy, reason: `${common}; ${where}. ${why[0].toUpperCase()}${why.slice(1)}.` };
}
