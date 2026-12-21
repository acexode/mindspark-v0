import { coverage } from "./result";
import type { IncorrectStatement, MarkingMode, PointStatus, TeachBackAttempt, TeachBackRecord, TeachBackSpec } from "./types";

/**
 * What the browser is given after marking: each key point's text with its status and the student's own words,
 * the incorrect statements with corrections, the coverage computed here, and the follow-up. Accepted phrases and
 * error phrases never leave the server.
 */
export interface PointView {
  id: string;
  text: string;
  status: PointStatus;
  evidence?: string;
}

export interface TeachBackView {
  mode: MarkingMode;
  coverage: number;
  best: number;
  points: PointView[];
  incorrect: IncorrectStatement[];
  followUp?: { pointId: string; question: string; answer?: string };
  badge: { earnedOn?: string; isNew: boolean };
  answer: string;
  savedAt: string;
}

export function toView(spec: Pick<TeachBackSpec, "points">, attempt: TeachBackAttempt, record: TeachBackRecord | undefined, isNewBadge = false): TeachBackView {
  const points: PointView[] = spec.points.map((point) => {
    const result = attempt.marking.points.find((p) => p.id === point.id);
    const view: PointView = { id: point.id, text: point.text, status: result?.status ?? "missing" };
    return result?.evidence ? { ...view, evidence: result.evidence } : view;
  });
  return {
    mode: attempt.marking.mode,
    coverage: coverage(points),
    best: Math.max(record?.best ?? 0, coverage(points)),
    points,
    incorrect: attempt.marking.incorrect,
    ...(attempt.followUp ? { followUp: attempt.followUp } : {}),
    badge: { ...(record?.badgeOn ? { earnedOn: record.badgeOn } : {}), isNew: isNewBadge },
    answer: attempt.answer,
    savedAt: attempt.savedAt,
  };
}
