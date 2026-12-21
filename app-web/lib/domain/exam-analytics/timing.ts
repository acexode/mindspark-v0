import type { AnalysisInput, MockEvent, QuarterStat, SectionTiming, Span } from "./types";

/** Fewer looked-at questions than this and a subject has no median: one slow question would dominate it. */
export const MIN_FOR_MEDIAN = 5;

const secondsBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 1000;

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** The end of the student's time: when they submitted, or the deadline if that came first. */
export function endOf(input: Pick<AnalysisInput, "submittedAt" | "deadline">): string {
  return Date.parse(input.submittedAt) < Date.parse(input.deadline) ? input.submittedAt : input.deadline;
}

export function sectionIndexOf(input: Pick<AnalysisInput, "sections">): Map<string, number> {
  const map = new Map<string, number>();
  input.sections.forEach((s, i) => s.questionIds.forEach((q) => map.set(q, i)));
  return map;
}

/**
 * Where the time went: a question is on screen from its view event until the next view (or the end).
 * Time before the first view is the page loading and belongs to no question. Events past the end are ignored.
 */
export function viewSpans(input: AnalysisInput): Span[] {
  const start = input.startedAt;
  const end = secondsBetween(start, endOf(input));
  const section = sectionIndexOf(input);
  const views = (input.events ?? []).filter((e) => e.e === "view" && section.has(e.q));
  const spans: Span[] = [];
  views.forEach((v, i) => {
    const from = Math.max(0, secondsBetween(start, v.t));
    const next = views[i + 1];
    const to = Math.min(end, next ? secondsBetween(start, next.t) : end);
    if (to > from) spans.push({ q: v.q, section: section.get(v.q)!, from, to });
  });
  return spans;
}

export function secondsByQuestion(spans: readonly Span[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of spans) out.set(s.q, (out.get(s.q) ?? 0) + (s.to - s.from));
  return out;
}

export function sectionTimings(input: AnalysisInput, seconds: ReadonlyMap<string, number>): SectionTiming[] {
  return input.sections.map((s) => {
    const looked = s.questionIds.map((q) => seconds.get(q) ?? 0).filter((v) => v > 0);
    return {
      subjectId: s.subjectId,
      name: s.name,
      questions: s.questionIds.length,
      answered: s.questionIds.filter((q) => input.answers[q]).length,
      correct: s.questionIds.filter((q) => input.marks[q]).length,
      seconds: looked.reduce((a, b) => a + b, 0),
      medianSeconds: looked.length >= MIN_FOR_MEDIAN ? median(looked) : null,
    };
  });
}

/** When each final answer was given: its last answer or change event, in seconds from the start. */
export function finalAnswerTimes(input: AnalysisInput): Map<string, number> {
  const out = new Map<string, number>();
  for (const e of input.events ?? []) {
    if ((e.e === "answer" || e.e === "change") && input.answers[e.q] === e.opt) out.set(e.q, secondsBetween(input.startedAt, e.t));
  }
  return out;
}

/** Which quarter of the time used a moment falls in, 1 to 4. */
export function quarterOf(at: number, used: number): number {
  if (used <= 0) return 1;
  return Math.min(4, Math.max(1, Math.floor((at / used) * 4) + 1));
}

/** Answers and right answers in each quarter of the time used, by when the final answer was given. */
export function quarterStats(input: AnalysisInput, answeredAt: ReadonlyMap<string, number>): QuarterStat[] {
  const used = secondsBetween(input.startedAt, endOf(input));
  const stats = [1, 2, 3, 4].map((quarter) => ({ quarter, answered: 0, correct: 0 }));
  for (const [q, at] of answeredAt) {
    const stat = stats[quarterOf(at, used) - 1];
    stat.answered++;
    if (input.marks[q]) stat.correct++;
  }
  return stats;
}

/** Questions whose answer was changed at least once, with the options in order. */
export function answerHistories(events: readonly MockEvent[] | undefined): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const e of events ?? []) {
    if ((e.e !== "answer" && e.e !== "change") || !e.opt) continue;
    const list = out.get(e.q) ?? [];
    if (list[list.length - 1] !== e.opt) list.push(e.opt);
    out.set(e.q, list);
  }
  return out;
}

export { secondsBetween };
