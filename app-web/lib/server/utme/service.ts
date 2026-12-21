import "server-only";
import { getSubject } from "@/lib/content/loader";
import { getUtmeContent, utmeSubject } from "@/lib/content/utme";
import { localDate } from "@/lib/domain/student/activity";
import type { StudentProfile } from "@/lib/domain/student/types";
import { addDays, daysBetween, dueReviews } from "@/lib/domain/utme/evidence";
import type { PacingDrill } from "@/lib/domain/exam-analytics/pacing";
import { buildDailySet, questionsForMinutes, type DailySet } from "@/lib/domain/utme/plan";
import { predict, questionsToTarget } from "@/lib/domain/utme/prediction";
import { promiseStatus, type PromiseStatus } from "@/lib/domain/utme/promise";
import { currentPhase, setTargets } from "@/lib/domain/utme/targets";
import type { Phase, Prediction, SubjectTarget, UtmeState } from "@/lib/domain/utme/types";
import { isMockEligible } from "@/lib/domain/utme/blueprint";
import { poolByLine, predictionLines } from "./bank";

export interface UtmeSubjectMeta {
  subjectId: string;
  name: string;
  slug: string;
  accent: string;
  icon: string;
  questionCount: number;
}

export function subjectMeta(subjectId: string): UtmeSubjectMeta {
  const subject = getSubject(subjectId);
  const exam = utmeSubject(subjectId);
  return {
    subjectId,
    name: exam?.displayName ?? subject?.name ?? subjectId,
    slug: subjectId.split(".").pop() ?? subjectId,
    accent: subject?.accentColor ?? "#3D3FD6",
    icon: subject?.icon ?? "Book",
    questionCount: exam?.questionCount ?? 40,
  };
}

/** The calendar date in Nigeria, so a student's day does not roll over at 11pm. */
export function todayIso(now = new Date()): string {
  return localDate(now);
}

export function answeredSet(profile: StudentProfile): Set<string> {
  return new Set(Object.values(profile.answeredQuestionIds).flat());
}

export function minutesOn(state: UtmeState, date: string): number {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 0 || day === 6 ? state.minutesPerDay.weekend : state.minutesPerDay.weekday;
}

/**
 * Plan days the promise is judged on: every finished day since setup in the window counts, even one the
 * student never opened. Only `done` is stored; `assigned` is what the plan would have asked for.
 */
export function planHistory(state: UtmeState, today: string): Record<string, { assigned: number; done: number }> {
  const out: Record<string, { assigned: number; done: number }> = {};
  const start = state.setupAt.slice(0, 10);
  for (let d = addDays(today, -28); d <= today; d = addDays(d, 1)) {
    if (d < start) continue;
    const done = state.planDays[d]?.done ?? 0;
    const assigned = state.planDays[d]?.assigned ?? questionsForMinutes(minutesOn(state, d));
    if (d === today && done < assigned) continue; // today is not over yet
    out[d] = { assigned, done };
  }
  return out;
}

export interface UtmeOverview {
  state: UtmeState;
  subjects: UtmeSubjectMeta[];
  prediction: Prediction;
  targets: SubjectTarget[] | null;
  phase: Phase | null;
  promise: PromiseStatus;
  daysToExam: number;
  gaps: Record<string, number>;
  reviewsDue: number;
  targetTotal: number;
  promiseTotal: number;
}

export function overview(profile: StudentProfile, today = todayIso()): UtmeOverview | null {
  const state = profile.utme;
  if (!state) return null;
  const exam = getUtmeContent().exam;
  const subjects = state.subjectIds.map(subjectMeta);
  const prediction = predict(state.subjectIds, predictionLines(state.subjectIds), state.lineStats, today);
  const targets = state.targets ?? null;
  const gaps = Object.fromEntries(
    (targets ?? []).map((t) => {
      const mid = prediction.subjects.find((p) => p.subjectId === t.subjectId)?.mid ?? 0;
      return [t.subjectId, questionsToTarget(mid, t.target, subjectMeta(t.subjectId).questionCount)];
    }),
  );
  return {
    state,
    subjects,
    prediction,
    targets,
    phase: targets ? currentPhase(prediction.subjects, targets) : null,
    promise: promiseStatus({ mocks: state.mocks, planDays: planHistory(state, today) }, today, exam?.promiseTotal),
    daysToExam: Math.max(0, daysBetween(today, state.examDate)),
    gaps,
    reviewsDue: dueReviews(state.reviewQueue, today).length,
    targetTotal: exam?.targetTotal ?? 220,
    promiseTotal: exam?.promiseTotal ?? 210,
  };
}

export function refreshTargets(state: UtmeState, today: string): SubjectTarget[] {
  const prediction = predict(state.subjectIds, predictionLines(state.subjectIds), state.lineStats, today);
  return setTargets(prediction.subjects, (id) => subjectMeta(id).name);
}

/**
 * Today's set for a student with targets. Callers freeze its questions in state so they do not reshuffle. `drill` is
 * the coach's timed drill when the latest mock calls for one (`utmePacingDrill`); it takes its minutes out of the day.
 */
export function buildToday(profile: StudentProfile, today = todayIso(), drill: PacingDrill | null = null): DailySet | null {
  const view = overview(profile, today);
  if (!view?.targets || view.phase === null) return null;
  const pool = Object.fromEntries(Object.entries(poolByLine(view.state.subjectIds)).map(([k, v]) => [k, v.filter(isMockEligible)]));
  return buildDailySet({
    today,
    phase: view.phase,
    targets: view.targets,
    lines: predictionLines(view.state.subjectIds),
    stats: view.state.lineStats,
    pool,
    answered: answeredSet(profile),
    reviewDue: dueReviews(view.state.reviewQueue, today).map((r) => r.questionId),
    minutes: minutesOn(view.state, today),
    drill,
  });
}
