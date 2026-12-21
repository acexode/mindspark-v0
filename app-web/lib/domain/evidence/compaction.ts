import type { EvidenceEvent, SummaryEvent } from "./types";

/** Past this size a log is compacted. */
export const COMPACT_AT_BYTES = 5 * 1024 * 1024;
/** Events older than this are folded into summaries. */
export const KEEP_MONTHS = 18;

export function compactionCutoff(now: Date, months = KEEP_MONTHS): string {
  const cutoff = new Date(now);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - months);
  return cutoff.toISOString();
}

export interface Counts {
  answers: number;
  correct: number;
  lessons: number;
  tutor: number;
  teachback: number;
  exams: number;
}

const EMPTY: Counts = { answers: 0, correct: 0, lessons: 0, tutor: 0, teachback: 0, exams: 0 };
/** Events with no subtopic (an exam session, a general tutor chat) are counted under this key. */
export const NO_SUBTOPIC = "*";

/** What an event adds to the counts; null for events compaction keeps as they are. */
function contribution(event: EvidenceEvent): Partial<Counts> | null {
  switch (event.k) {
    case "answer":
      return { answers: 1, correct: event.ok ? 1 : 0 };
    case "lesson":
      return { lessons: 1 };
    case "tutor":
      return { tutor: 1 };
    case "teachback":
      return { teachback: 1 };
    case "exam":
      return { exams: 1 };
    case "summary":
      return { answers: event.answers, correct: event.correct, lessons: event.lessons, tutor: event.tutor, teachback: event.teachback, exams: event.exams };
    // A misconception's status history is state, not a count, and an import is provenance: never folded away.
    // Worked-example events are not counted in summaries yet; they are few (a handful per walkthrough) and kept as they are.
    case "misconception":
    case "import":
    case "worked-example":
      return null;
  }
}

function keyOf(event: EvidenceEvent): string {
  return "sub" in event && event.sub ? event.sub : NO_SUBTOPIC;
}

function add(into: Counts, more: Partial<Counts>): Counts {
  return {
    answers: into.answers + (more.answers ?? 0),
    correct: into.correct + (more.correct ?? 0),
    lessons: into.lessons + (more.lessons ?? 0),
    tutor: into.tutor + (more.tutor ?? 0),
    teachback: into.teachback + (more.teachback ?? 0),
    exams: into.exams + (more.exams ?? 0),
  };
}

/** Totals per subtopic, counting raw events and earlier summaries alike. Compaction must leave this unchanged. */
export function countsBySubtopic(events: readonly EvidenceEvent[]): Record<string, Counts> {
  const out: Record<string, Counts> = {};
  for (const event of events) {
    const more = contribution(event);
    if (!more) continue;
    const key = keyOf(event);
    out[key] = add(out[key] ?? EMPTY, more);
  }
  return out;
}

/**
 * Folds every countable event dated before `cutoff` (and any earlier summaries) into one summary per subtopic,
 * and keeps the rest in their original order after the summaries. Counts per subtopic are unchanged.
 * Returns the input untouched when there is nothing old enough to fold.
 */
export function compactEvents(events: readonly EvidenceEvent[], cutoff: string): { events: EvidenceEvent[]; folded: number } {
  const old: EvidenceEvent[] = [];
  const kept: EvidenceEvent[] = [];
  for (const event of events) {
    const foldable = event.at < cutoff && contribution(event) !== null;
    (foldable ? old : kept).push(event);
  }
  const rawOld = old.filter((e) => e.k !== "summary").length;
  if (rawOld === 0) return { events: [...events], folded: 0 };

  const firstSeen: Record<string, string> = {};
  for (const event of old) {
    const key = keyOf(event);
    const start = event.k === "summary" ? event.from : event.at;
    if (!firstSeen[key] || start < firstSeen[key]) firstSeen[key] = start;
  }

  const summaries: SummaryEvent[] = Object.entries(countsBySubtopic(old))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, counts]) => ({
      k: "summary",
      at: cutoff,
      from: firstSeen[key],
      ...(key === NO_SUBTOPIC ? {} : { sub: key }),
      ...counts,
    }));
  return { events: [...summaries, ...kept], folded: rawOld };
}
