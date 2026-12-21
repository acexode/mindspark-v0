import { finding, mainSubject, inPaperOrder, nameOf, sectionAccuracy, subjectOf, weightOf, type AnalysisContext } from "./context";
import { endOf, median, quarterOf, quarterStats, secondsBetween } from "./timing";
import type { Finding } from "./types";

/** A wrong answer given in under this share of the student's median time for the subject was rushed. */
export const RUSH_FRACTION = 1 / 3;
export const MIN_RUSHED = 2;
/** A question that took over this many times the subject median is a time sink... */
export const SINK_FACTOR = 3;
/** ...as long as it also took at least this long, so a fast student's 30 seconds is not a "sink". */
export const SINK_FLOOR_SECONDS = 45;
/** Sinks are reported once their extra time adds up to this much. */
export const MIN_SINK_EXTRA_SECONDS = 120;
/** Fatigue needs this many answers in both the first and the last quarter. */
export const MIN_QUARTER_ANSWERS = 8;
/** ...and a drop of at least this much in raw accuracy, and FATIGUE_ADJUSTED_DROP once subjects are allowed for. */
export const FATIGUE_DROP = 0.15;
export const FATIGUE_ADJUSTED_DROP = 0.1;

const fmt = (s: number) => `${Math.round(s)} seconds`;

/** Wrong answers given far faster than the student's own median for that subject. */
export function rushedIds(ctx: AnalysisContext): Set<string> {
  const out = new Set<string>();
  ctx.input.sections.forEach((s, i) => {
    const med = ctx.sections[i].medianSeconds;
    if (med === null) return;
    for (const q of s.questionIds) {
      const t = ctx.seconds.get(q) ?? 0;
      if (ctx.input.answers[q] && !ctx.input.marks[q] && t > 0 && t < med * RUSH_FRACTION) out.add(q);
    }
  });
  return out;
}

export function rushedFinding(ctx: AnalysisContext): Finding | null {
  const rushed = rushedIds(ctx);
  if (rushed.size < MIN_RUSHED) return null;
  const ids = inPaperOrder(ctx, rushed);
  // Each rushed question, given its time, is as likely to be right as the student's other answers in that subject.
  let stake = 0;
  for (const q of ids) stake += weightOf(ctx, q) * sectionAccuracy(ctx, ctx.sectionOf.get(q)!, rushed);
  const subjectId = mainSubject(ctx, ids);
  const index = ctx.input.sections.findIndex((s) => s.subjectId === (subjectId ?? subjectOf(ctx, ids[0])));
  const med = ctx.sections[index].medianSeconds ?? 0;
  return finding({
    kind: "rushed",
    tone: "fix",
    marksAtStake: stake,
    questionIds: ids,
    subjectId,
    facts: { count: ids.length, medianSeconds: Math.round(med), underSeconds: Math.round(med * RUSH_FRACTION) },
    reason: `${ids.length} wrong answers were given in under a third of your usual time for the subject (in ${nameOf(ctx, ctx.input.sections[index].subjectId)}, under ${fmt(med * RUSH_FRACTION)} against your usual ${fmt(med)}). Given your normal time, you get about ${Math.round(sectionAccuracy(ctx, index, rushed) * 100)}% of such questions right.`,
  });
}

export function sinkIds(ctx: AnalysisContext): string[] {
  const out: string[] = [];
  ctx.input.sections.forEach((s, i) => {
    const med = ctx.sections[i].medianSeconds;
    if (med === null) return;
    for (const q of s.questionIds) {
      const t = ctx.seconds.get(q) ?? 0;
      if (t > med * SINK_FACTOR && t >= SINK_FLOOR_SECONDS) out.push(q);
    }
  });
  return out;
}

/**
 * Time sinks cost marks only when time ran short: the extra time could have gone to the blanks and the
 * rushed answers. Each recovered question is worth the student's overall accuracy.
 */
export function sinksFinding(ctx: AnalysisContext): Finding | null {
  const ids = sinkIds(ctx);
  if (ids.length === 0) return null;
  const extra = ids.reduce((sum, q) => sum + (ctx.seconds.get(q) ?? 0) - (ctx.sections[ctx.sectionOf.get(q)!].medianSeconds ?? 0), 0);
  if (extra < MIN_SINK_EXTRA_SECONDS) return null;
  const all = ctx.order;
  const pressured = all.filter((q) => !ctx.input.answers[q]).length + rushedIds(ctx).size;
  const looked = [...ctx.seconds.values()];
  const typical = median(looked) ?? 1;
  const recoverable = Math.min(pressured, extra / typical);
  const answered = all.filter((q) => ctx.input.answers[q]);
  const accuracy = answered.length ? answered.filter((q) => ctx.input.marks[q]).length / answered.length : 0;
  const avgWeight = all.reduce((sum, q) => sum + weightOf(ctx, q), 0) / Math.max(1, all.length);
  const stillWrong = ids.filter((q) => !ctx.input.marks[q]).length;
  return finding({
    kind: "sinks",
    tone: "fix",
    marksAtStake: recoverable * accuracy * avgWeight,
    questionIds: ids,
    subjectId: mainSubject(ctx, ids),
    facts: { count: ids.length, extraMinutes: Math.round(extra / 60), stillWrong, pressured, longestSeconds: Math.round(Math.max(...ids.map((q) => ctx.seconds.get(q) ?? 0))) },
    reason: `${ids.length} question${ids.length === 1 ? "" : "s"} took over three times your usual time for the subject, ${Math.round(extra / 60)} minutes more than usual between them, and ${stillWrong} of them still ended wrong. ${pressured > 0 ? `That time could have gone to ${pressured} blank or rushed question${pressured === 1 ? "" : "s"}.` : "You finished everything this time, so the cost was small."}`,
  });
}

/**
 * Accuracy in the last quarter of the time used against the first. Each answer is compared with the
 * student's accuracy in its own subject, so doing the hardest subject last does not look like tiredness.
 */
export function fatigueFinding(ctx: AnalysisContext): Finding | null {
  const used = secondsBetween(ctx.input.startedAt, endOf(ctx.input));
  const [first, , , last] = quarterStats(ctx.input, ctx.answeredAt);
  if (first.answered < MIN_QUARTER_ANSWERS || last.answered < MIN_QUARTER_ANSWERS) return null;
  const residual = (quarter: number) => {
    const ids = [...ctx.answeredAt.entries()].filter(([, at]) => quarterOf(at, used) === quarter).map(([q]) => q);
    const sum = ids.reduce((acc, q) => acc + (ctx.input.marks[q] ? 1 : 0) - sectionAccuracy(ctx, ctx.sectionOf.get(q)!), 0);
    return { ids, mean: sum / Math.max(1, ids.length) };
  };
  const rawDrop = first.correct / first.answered - last.correct / last.answered;
  const early = residual(1);
  const late = residual(4);
  const adjustedDrop = early.mean - late.mean;
  if (rawDrop < FATIGUE_DROP || adjustedDrop < FATIGUE_ADJUSTED_DROP) return null;
  const stake = late.ids.reduce((sum, q) => sum + weightOf(ctx, q), 0) * adjustedDrop;
  return finding({
    kind: "fatigue",
    tone: "fix",
    marksAtStake: stake,
    questionIds: [],
    facts: {
      firstPercent: Math.round((first.correct / first.answered) * 100),
      lastPercent: Math.round((last.correct / last.answered) * 100),
      lastAnswered: last.answered,
      quarterMinutes: Math.round(used / 240),
    },
    reason: `In the last quarter of your time you got ${last.correct} of ${last.answered} right (${Math.round((last.correct / last.answered) * 100)}%), against ${first.correct} of ${first.answered} (${Math.round((first.correct / first.answered) * 100)}%) in the first. Allowing for which subjects you were on, that is still a drop of ${Math.round(adjustedDrop * 100)} points.`,
  });
}
