import { answerHistories, finalAnswerTimes, secondsByQuestion, sectionIndexOf, sectionTimings, viewSpans } from "./timing";
import type { AnalysisInput, Finding, SectionTiming, Span } from "./types";

/** Everything the finding rules share, worked out once per session. */
export interface AnalysisContext {
  input: AnalysisInput;
  hasEvents: boolean;
  spans: Span[];
  seconds: Map<string, number>;
  sectionOf: Map<string, number>;
  sections: SectionTiming[];
  answeredAt: Map<string, number>;
  histories: Map<string, string[]>;
  /** In paper order. */
  order: string[];
}

export function buildContext(input: AnalysisInput): AnalysisContext {
  const spans = viewSpans(input);
  const seconds = secondsByQuestion(spans);
  return {
    input,
    hasEvents: (input.events?.length ?? 0) > 0,
    spans,
    seconds,
    sectionOf: sectionIndexOf(input),
    sections: sectionTimings(input, seconds),
    answeredAt: finalAnswerTimes(input),
    histories: answerHistories(input.events),
    order: input.sections.flatMap((s) => s.questionIds),
  };
}

export const round1 = (n: number) => Math.round(n * 10) / 10;

export function weightOf(ctx: AnalysisContext, q: string): number {
  const i = ctx.sectionOf.get(q);
  return i === undefined ? 0 : ctx.input.sections[i].weight;
}

export function subjectOf(ctx: AnalysisContext, q: string): string | undefined {
  const i = ctx.sectionOf.get(q);
  return i === undefined ? undefined : ctx.input.sections[i].subjectId;
}

export function nameOf(ctx: AnalysisContext, subjectId: string): string {
  return ctx.input.sections.find((s) => s.subjectId === subjectId)?.name ?? subjectId;
}

/** Share of answered questions in a section that were right; 0 when none were answered. */
export function sectionAccuracy(ctx: AnalysisContext, index: number, exclude?: ReadonlySet<string>): number {
  const answered = ctx.input.sections[index].questionIds.filter((q) => ctx.input.answers[q] && !exclude?.has(q));
  return answered.length === 0 ? 0 : answered.filter((q) => ctx.input.marks[q]).length / answered.length;
}

/** The subject behind most of the questions, if it has more than half of them. */
export function mainSubject(ctx: AnalysisContext, ids: readonly string[]): string | undefined {
  const counts = new Map<string, number>();
  for (const q of ids) {
    const s = subjectOf(ctx, q);
    if (s) counts.set(s, (counts.get(s) ?? 0) + 1);
  }
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  return top && top[1] * 2 > ids.length ? top[0] : undefined;
}

export function inPaperOrder(ctx: AnalysisContext, ids: Iterable<string>): string[] {
  const set = new Set(ids);
  return ctx.order.filter((q) => set.has(q));
}

export function finding(f: Omit<Finding, "marksAtStake"> & { marksAtStake: number }): Finding {
  return { ...f, marksAtStake: round1(f.marksAtStake) };
}
