import "server-only";
import { ssceSubject } from "@/lib/content/ssce";
import { gradeFor, isCredit, pointsToCredit } from "@/lib/domain/ssce/grades";
import type { StudentProfile } from "@/lib/domain/student/types";
import { buildCoachView, type CoachOptions, type CoachView } from "@/lib/server/exams/coach";
import { readTrend, type TrendPoint, type TrendReading } from "@/lib/domain/exam-analytics/trend";
import type { PacingDrill } from "@/lib/domain/exam-analytics/pacing";
import { drillDoneOn } from "@/lib/domain/exam-analytics/drill";
import { hubTrend, latestPacingDrill, sameSubjects, trendFor } from "@/lib/server/exams/insights";
import { listSsceMocks, type SsceMockSession } from "./mock-store";
import { gradeBands, ssceSubjectMeta, type SsceSubjectMeta } from "./service";

/** The marks the student got, and how many reach a credit. */
export interface SsceObjectiveScore {
  correct: number;
  total: number;
  percent: number;
  credit: boolean;
  /** Percentage points short of a credit; 0 at credit. */
  toCredit: number;
  /** Right answers that reach a credit on this paper. */
  needed: number;
}

export function ssceObjectiveScore(session: SsceMockSession): SsceObjectiveScore {
  const section = session.sections[0];
  const marks = session.marks ?? {};
  const correct = section.questionIds.filter((q) => marks[q]).length;
  const total = section.questionIds.length;
  const percent = total ? Math.round((correct / total) * 100) : 0;
  const { bands, creditGrade } = gradeBands();
  const credit = isCredit(gradeFor(percent, bands).grade, bands, creditGrade);
  const toCredit = pointsToCredit(percent, bands, creditGrade);
  return { correct, total, percent, credit, toCredit, needed: credit ? correct : correct + Math.ceil((toCredit / 100) * total) };
}

export function ssceSessionMeta(session: SsceMockSession): SsceSubjectMeta | null {
  const exam = ssceSubject(session.sections[0]?.subjectId ?? "");
  return exam ? ssceSubjectMeta(exam) : null;
}

/** How the coach reads a WAEC/NECO objective paper: one subject, one mark a question, against a credit. */
export function ssceCoachOptions(session: SsceMockSession, profile: StudentProfile, meta: SsceSubjectMeta): CoachOptions {
  const s = ssceObjectiveScore(session);
  const { creditGrade } = gradeBands();
  return {
    subjects: [{ subjectId: meta.subjectId, name: meta.name, accent: meta.accent }],
    weight: () => 1,
    mastery: profile.mastery,
    score: { value: s.correct, max: s.total, target: s.needed, targetLabel: `a credit (${creditGrade} or better)`, targetShort: s.credit ? "Credit reached" : `Credit at ${s.needed}` },
    unit: { one: "question", many: "questions" },
  };
}

export function ssceCoachView(session: SsceMockSession, profile: StudentProfile): CoachView | null {
  const meta = ssceSessionMeta(session);
  return meta ? buildCoachView(session, ssceCoachOptions(session, profile, meta)) : null;
}

/** The objective paper allows about this many seconds a question, from its layout. */
export function sscePace(meta: SsceSubjectMeta): number {
  return Math.round((meta.exam.objective.minutes * 60) / Math.max(1, meta.exam.objective.questionCount));
}

export const SSCE_TREND_NOUN = { one: "paper", many: "papers" };

/** This paper against the student's earlier objective papers in the same subject. */
export async function ssceCoachTrend(profileId: string, session: SsceMockSession): Promise<{ points: TrendPoint[]; reading: TrendReading }> {
  const points = trendFor(await listSsceMocks(profileId), session, sameSubjects);
  return { points, reading: readTrend(points, SSCE_TREND_NOUN) };
}

/**
 * The timed drill each subject's latest objective paper calls for, while it is recent: the WAEC/NECO side of the
 * planner. Keyed by subject id; subjects whose last paper was well paced are left out.
 */
export async function sscePacingDrills(profileId: string, profile: StudentProfile, today: string): Promise<Map<string, PacingDrill>> {
  const sessions = await listSsceMocks(profileId);
  const out = new Map<string, PacingDrill>();
  for (const subjectId of new Set(sessions.map((s) => s.sections[0]?.subjectId).filter(Boolean))) {
    const meta = ssceSessionMeta(sessions.find((s) => s.sections[0]?.subjectId === subjectId)!);
    if (!meta) continue;
    const drill = latestPacingDrill(
      sessions.filter((s) => s.sections[0]?.subjectId === subjectId),
      { today, view: (s) => buildCoachView(s, ssceCoachOptions(s, profile, meta)), label: () => `Your last ${meta.shortName} paper`, examPace: () => sscePace(meta) },
    );
    if (drill) out.set(subjectId, drillDoneOn(profile.ssce?.drills, subjectId, today) ? { ...drill, doneToday: true } : drill);
  }
  return out;
}

/** Each subject's trend for the WAEC/NECO hub, once it has three coached objective papers. Keyed by subject id. */
export async function ssceHubTrends(profileId: string): Promise<Map<string, { sessionId: string; points: TrendPoint[]; reading: TrendReading }>> {
  const sessions = await listSsceMocks(profileId);
  const out = new Map<string, { sessionId: string; points: TrendPoint[]; reading: TrendReading }>();
  for (const subjectId of new Set(sessions.map((s) => s.sections[0]?.subjectId).filter((id): id is string => Boolean(id)))) {
    const found = hubTrend(sessions.filter((s) => s.sections[0]?.subjectId === subjectId), sameSubjects);
    if (found) out.set(subjectId, { sessionId: found.latest.id, points: found.points, reading: readTrend(found.points, SSCE_TREND_NOUN) });
  }
  return out;
}
