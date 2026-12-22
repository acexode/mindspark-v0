import "server-only";
import { pacingDrill, pacingIsFresh, type PacingDrill } from "@/lib/domain/exam-analytics/pacing";
import { trendPoint, trendWindow, type TrendPoint } from "@/lib/domain/exam-analytics/trend";
import type { CoachView } from "./coach";
import type { MockSessionOf } from "./mock-store";
import { coachInput } from "./paper";

type Session = MockSessionOf<string>;

const marked = (s: Session): s is Session & { submittedAt: string; marks: Record<string, boolean> } => Boolean(s.submittedAt && s.marks);
const newestFirst = (a: Session, b: Session) => Date.parse(b.submittedAt ?? "") - Date.parse(a.submittedAt ?? "");

/**
 * The trend points for the papers comparable to `current` (same kind of paper, same subjects), up to and including
 * it. Papers from before the coach's trail are left out: they have no timing to compare.
 */
export function trendFor<S extends Session>(sessions: readonly S[], current: S, comparable: (a: S, b: S) => boolean): TrendPoint[] {
  const points = sessions
    .filter((s) => marked(s) && (s.id === current.id || comparable(s, current)))
    .map((s) => {
      // Trend counts need neither names, weights nor mastery: only answers, marks and the trail.
      const input = coachInput(s, () => ({ name: s.kind, weight: 1 }), {});
      return input ? trendPoint(s.id, input) : null;
    })
    .filter((p): p is TrendPoint => p !== null);
  return trendWindow(points, current.id);
}

export const sameSubjects = (a: Session, b: Session) => a.kind === b.kind && a.sections.map((s) => s.subjectId).join() === b.sections.map((s) => s.subjectId).join();

export interface PacingSource<S extends Session> {
  today: string;
  view: (session: S) => CoachView | null;
  /** "Your last mock", "Your last Physics paper". */
  label: (session: S) => string;
  examPace: (session: S) => number;
}

/**
 * The timed drill the latest timed paper calls for, while it is recent. Only the latest paper with a trail counts:
 * if the student's pacing was fine on it, an older paper's trouble is treated as fixed.
 */
export function latestPacingDrill<S extends Session>(sessions: readonly S[], src: PacingSource<S>): PacingDrill | null {
  const latest = sessions.filter((s) => marked(s) && (s.events?.length ?? 0) > 0).sort(newestFirst)[0];
  if (!latest?.submittedAt || !pacingIsFresh(latest.submittedAt, src.today)) return null;
  const view = src.view(latest);
  return view ? pacingDrill(view.analysis, { sessionId: latest.id, paperLabel: src.label(latest), examPace: src.examPace(latest) }) : null;
}

/** A trend goes on the UTME and WAEC/NECO hubs once this many comparable timed papers exist (plan 3.5). */
export const HUB_TREND_MIN = 3;

/**
 * The trend for a hub: the newest coached paper that has at least HUB_TREND_MIN comparable papers up to it, with
 * those papers; null before then (the Coach tab still shows one or two). A newer paper of another kind (a subject
 * mock between full mocks) does not hide the full mocks' trend.
 */
export function hubTrend<S extends Session>(sessions: readonly S[], comparable: (a: S, b: S) => boolean): { latest: S; points: TrendPoint[] } | null {
  for (const latest of sessions.filter((s) => marked(s) && (s.events?.length ?? 0) > 0).sort(newestFirst)) {
    const points = trendFor(sessions, latest, comparable);
    if (points.length >= HUB_TREND_MIN) return { latest, points };
  }
  return null;
}
