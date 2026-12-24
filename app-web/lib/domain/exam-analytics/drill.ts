/**
 * The coach's timed drill: a short set at a per-question pace taken from the coach's time plan. The pace only
 * shapes the clock on screen; answers are graded like any practice answer and nothing is taken off for time.
 */

export const DRILL_PACE_MIN = 15;
export const DRILL_PACE_MAX = 180;

/** A pace from a link: whole seconds within bounds, else the exam's own pace. */
export function drillPace(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  if (!raw || !Number.isFinite(n)) return Math.round(fallback);
  return Math.min(DRILL_PACE_MAX, Math.max(DRILL_PACE_MIN, Math.round(n)));
}

export interface DrillSummary {
  answered: number;
  right: number;
  withinPace: number;
  /** Right answers given within the pace: the habit the drill trains. */
  rightWithinPace: number;
  averageSeconds: number;
}

export function summariseDrill(results: ReadonlyArray<{ seconds: number; correct: boolean }>, pace: number): DrillSummary {
  const within = results.filter((r) => r.seconds <= pace);
  return {
    answered: results.length,
    right: results.filter((r) => r.correct).length,
    withinPace: within.length,
    rightWithinPace: within.filter((r) => r.correct).length,
    averageSeconds: results.length ? Math.round(results.reduce((s, r) => s + r.seconds, 0) / results.length) : 0,
  };
}

/** One sentence on how the drill went, for the end screen. */
export function drillVerdict(s: DrillSummary, pace: number): string {
  if (s.answered === 0) return "No answers yet.";
  const paceLine = s.withinPace === s.answered ? `Every answer came within ${pace} seconds` : `${s.withinPace} of ${s.answered} answers came within ${pace} seconds`;
  const speed = s.averageSeconds < pace * 0.4 ? " You averaged well under the pace; use the time to read each question to the end." : "";
  return `${paceLine}, and ${s.rightWithinPace} of those were right.${speed}`;
}

/** A finished timed drill, kept on the exam state so the study plan knows it was done. */
export interface DrillRecord {
  /** yyyy-mm-dd (Lagos) the drill was finished. */
  on: string;
  subjectId: string;
  /** Seconds a question on the drill clock. */
  seconds: number;
  /** How many were right, of how many, as the server marked them. Absent on drills from before scores were kept. */
  right?: number;
  of?: number;
}

/** The most recent drills kept; older ones say nothing the plan needs. */
export const DRILL_RECORDS_KEPT = 20;

/** Adds a finished drill, newest first, keeping the last few. */
export function withDrill(records: readonly DrillRecord[] | undefined, record: DrillRecord): DrillRecord[] {
  return [record, ...(records ?? [])].slice(0, DRILL_RECORDS_KEPT);
}

/** Whether a drill in this subject was finished today: the plan then shows the suggestion as done. */
export function drillDoneOn(records: readonly DrillRecord[] | undefined, subjectId: string, day: string): boolean {
  return (records ?? []).some((r) => r.subjectId === subjectId && r.on === day);
}

/** "8 of 10 right", or null for a drill with no score (or one that makes no sense, from a file made by hand). */
export function drillScore(record: DrillRecord): string | null {
  const { right, of } = record;
  if (!Number.isInteger(right) || !Number.isInteger(of) || of! <= 0 || right! < 0 || right! > of!) return null;
  return `${right} of ${of} right`;
}

/** A drill under way. The server writes down each answer it marks, so the score never comes from the browser. */
export interface OpenDrill {
  id: string;
  subjectId: string;
  questionIds: string[];
  /** Question id → whether the first answer to it was right. */
  marks: Record<string, boolean>;
}

/** Enough for a second tab; a drill left half done is dropped as newer ones open. */
export const OPEN_DRILLS_KEPT = 3;

/** The part of an exam's state the drills use; UTME and WAEC/NECO each have one. */
export interface DrillState {
  drills?: DrillRecord[];
  openDrills?: OpenDrill[];
}

export function openDrill<S extends DrillState>(state: S, drill: Omit<OpenDrill, "marks">): S {
  return { ...state, openDrills: [{ ...drill, marks: {} }, ...(state.openDrills ?? [])].slice(0, OPEN_DRILLS_KEPT) };
}

/** Writes down one marked answer. The first answer to a question stands; a question from outside the drill changes nothing. */
export function markDrill<S extends DrillState>(state: S, id: string, questionId: string, correct: boolean): S {
  const drill = state.openDrills?.find((d) => d.id === id);
  if (!drill || !drill.questionIds.includes(questionId) || questionId in drill.marks) return state;
  const marked = { ...drill, marks: { ...drill.marks, [questionId]: correct } };
  return { ...state, openDrills: state.openDrills!.map((d) => (d.id === id ? marked : d)) };
}

/** Closes a drill whose every question was answered and keeps it with its score; null when there is no such drill. */
export function closeDrill<S extends DrillState>(state: S, id: string, on: string, seconds: number): S | null {
  const drill = state.openDrills?.find((d) => d.id === id);
  if (!drill || drill.questionIds.length === 0 || !drill.questionIds.every((q) => q in drill.marks)) return null;
  const right = drill.questionIds.filter((q) => drill.marks[q]).length;
  return {
    ...state,
    drills: withDrill(state.drills, { on, subjectId: drill.subjectId, seconds, right, of: drill.questionIds.length }),
    openDrills: state.openDrills!.filter((d) => d.id !== id),
  };
}
