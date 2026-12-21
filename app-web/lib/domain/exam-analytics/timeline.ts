import type { Span, TimePlan } from "./types";

export interface TimelineBlock {
  section: number;
  /** Seconds from the start of the paper. */
  from: number;
  to: number;
}

export interface SinkMark {
  q: string;
  section: number;
  /** Where to draw the mark: the middle of the question's longest visit. */
  at: number;
  seconds: number;
}

/** Back-to-back visits in the same section become one block, so a 180-question paper draws as a few bands. */
export function timelineBlocks(spans: readonly Span[]): TimelineBlock[] {
  const out: TimelineBlock[] = [];
  for (const s of spans) {
    const last = out[out.length - 1];
    if (last && last.section === s.section && s.from - last.to < 1) last.to = s.to;
    else out.push({ section: s.section, from: s.from, to: s.to });
  }
  return out;
}

export function sinkMarks(spans: readonly Span[], sinkIds: readonly string[]): SinkMark[] {
  return sinkIds.flatMap((q) => {
    const visits = spans.filter((s) => s.q === q);
    if (visits.length === 0) return [];
    const longest = visits.reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a));
    const seconds = visits.reduce((sum, s) => sum + s.to - s.from, 0);
    return [{ q, section: longest.section, at: (longest.from + longest.to) / 2, seconds }];
  });
}

/** The plan drawn on the same scale: each subject in paper order, then the review minutes. */
export function planBlocks(plan: TimePlan): Array<TimelineBlock | { section: "review"; from: number; to: number }> {
  let at = 0;
  const blocks: Array<TimelineBlock | { section: "review"; from: number; to: number }> = plan.rows.map((row, section) => {
    const block = { section, from: at, to: at + row.minutes * 60 };
    at = block.to;
    return block;
  });
  blocks.push({ section: "review", from: at, to: Math.max(at, plan.totalMinutes * 60) });
  return blocks;
}

/** Tick marks every 5, 10, 15 or 30 minutes: the finest step that gives at most six intervals. */
export function ticks(totalSeconds: number): number[] {
  const minutes = totalSeconds / 60;
  const step = [5, 10, 15, 30].find((m) => minutes / m <= 6) ?? 60;
  const out: number[] = [];
  for (let m = 0; m <= minutes + 0.01; m += step) out.push(m * 60);
  return out;
}
