import { DRILL_PACE_MAX, DRILL_PACE_MIN } from "./drill";
import type { CoachAnalysis, Finding } from "./types";
import { DRILL_SIZE } from "./wording";

/**
 * Whether the latest timed paper showed pacing trouble, and if so the timed drill the study plan should offer.
 * Only three findings are about pace: questions that held the student up, wrong answers given too fast, and
 * accuracy falling away late in the paper. The others (blanks, changed answers) are fixed by habits, not by drilling.
 */
export type PacingKind = "sinks" | "rushed" | "fatigue";
const PACING_KINDS: readonly PacingKind[] = ["sinks", "rushed", "fatigue"];

/** A suggestion from a paper older than this is stale: the student has moved on, or should sit another mock. */
export const PACING_FRESH_DAYS = 14;

export interface PacingDrill {
  kind: PacingKind;
  subjectId: string;
  /** Seconds per question on the drill clock. */
  seconds: number;
  count: number;
  /** About how long the drill takes, including reading each explanation. */
  minutes: number;
  /** One sentence, starting from the paper it came from: "Your last mock: 9 questions took 2 minutes or more." */
  reason: string;
  /** The paper the suggestion came from. */
  sessionId: string;
  /** A drill in this subject was already finished today: the plan shows it as done, not as a task. */
  doneToday?: boolean;
}

export interface PacingOptions {
  sessionId: string;
  /** "Your last mock", "Your last Physics paper". */
  paperLabel: string;
  /** The exam's own pace, when the time plan has none for the subject. */
  examPace: number;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const round5 = (s: number) => Math.max(5, Math.round(s / 5) * 5);
const floor5 = (s: number) => Math.max(5, Math.floor(s / 5) * 5);

/** "2 minutes", "a minute", "50 seconds": the shortest time every one of the questions reached. */
function atLeast(seconds: number): string {
  if (seconds >= 120) return `${Math.floor(seconds / 60)} minutes`;
  if (seconds >= 60) return "a minute";
  return `${floor5(seconds)} seconds`;
}

function secondsOn(analysis: CoachAnalysis, ids: readonly string[]): number[] {
  const totals = new Map<string, number>();
  for (const s of analysis.spans) if (ids.includes(s.q)) totals.set(s.q, (totals.get(s.q) ?? 0) + (s.to - s.from));
  return [...totals.values()];
}

/** The subject the drill should be in: the finding's own, else where most of its questions were, else the slowest. */
function subjectFor(analysis: CoachAnalysis, f: Finding): string | undefined {
  if (f.subjectId) return f.subjectId;
  const counts = new Map<number, number>();
  for (const s of analysis.spans) if (f.questionIds.includes(s.q)) counts.set(s.section, (counts.get(s.section) ?? 0) + 1);
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  if (top) return analysis.sections[top[0]]?.subjectId;
  const slowest = [...analysis.sections].filter((s) => s.questions > 0).sort((a, b) => b.seconds / b.questions - a.seconds / a.questions)[0];
  return slowest?.subjectId;
}

function reasonFor(analysis: CoachAnalysis, f: Finding & { kind: PacingKind }, label: string): string {
  const x = f.facts;
  switch (f.kind) {
    case "sinks": {
      const shortest = Math.min(...secondsOn(analysis, f.questionIds));
      return `${label}: ${plural(x.count, "question")} took ${atLeast(Number.isFinite(shortest) ? shortest : x.longestSeconds)} or more${x.count === 1 ? "" : " each"}.`;
    }
    case "rushed":
      return `${label}: ${plural(x.count, "wrong answer")} came in under ${x.underSeconds} seconds${x.count === 1 ? "" : " each"}.`;
    case "fatigue":
      return `${label}: you got ${x.lastPercent}% right in the last ${x.quarterMinutes} minutes, against ${x.firstPercent}% in the first.`;
  }
}

/**
 * The drill a paper calls for, or null when its pacing was fine (or it has no timing). The strongest pacing finding
 * wins, since findings arrive ranked by marks at stake. The pace is the time plan's for that subject.
 */
export function pacingDrill(analysis: CoachAnalysis, opts: PacingOptions): PacingDrill | null {
  if (!analysis.hasEvents) return null;
  const f = analysis.findings.find((x): x is Finding & { kind: PacingKind } => x.tone === "fix" && (PACING_KINDS as readonly string[]).includes(x.kind));
  if (!f) return null;
  const subjectId = subjectFor(analysis, f);
  if (!subjectId) return null;
  const planned = analysis.plan?.rows.find((r) => r.subjectId === subjectId)?.secondsPerQuestion;
  const seconds = Math.min(DRILL_PACE_MAX, Math.max(DRILL_PACE_MIN, round5(planned ?? opts.examPace)));
  return {
    kind: f.kind,
    subjectId,
    seconds,
    count: DRILL_SIZE,
    // The clock time plus about 20 seconds a question to read the explanation.
    minutes: Math.ceil((DRILL_SIZE * (seconds + 20)) / 60),
    reason: reasonFor(analysis, f, opts.paperLabel),
    sessionId: opts.sessionId,
  };
}

/** True while a paper submitted at `submittedAt` is recent enough to steer today's plan. */
export function pacingIsFresh(submittedAt: string, today: string): boolean {
  const days = (Date.parse(today) - Date.parse(submittedAt.slice(0, 10))) / 86_400_000;
  return days <= PACING_FRESH_DAYS;
}
