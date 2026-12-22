import "server-only";
import { scorePaper } from "@/lib/domain/utme/scoring";
import type { StudentProfile } from "@/lib/domain/student/types";
import { buildCoachView, type CoachOptions, type CoachView } from "@/lib/server/exams/coach";
import { readTrend, type TrendPoint, type TrendReading } from "@/lib/domain/exam-analytics/trend";
import type { PacingDrill } from "@/lib/domain/exam-analytics/pacing";
import { drillDoneOn } from "@/lib/domain/exam-analytics/drill";
import { hubTrend, latestPacingDrill, sameSubjects, trendFor } from "@/lib/server/exams/insights";
import { listMocks, type MockSession } from "./mock-store";
import { subjectMeta } from "./service";

/** The UTME allows about 40 seconds a question. */
export const UTME_PACE = 40;

/** How the coach reads a UTME mock: each subject is scored out of 100, against the student's subject targets. */
export function utmeCoachOptions(session: MockSession, profile: StudentProfile): CoachOptions {
  const marks = session.marks ?? {};
  const correct = new Set(Object.keys(marks).filter((q) => marks[q]));
  const score = scorePaper(session.sections, correct, new Set(Object.keys(session.answers)));
  const targets = session.sections.map((s) => profile.utme?.targets?.find((t) => t.subjectId === s.subjectId)?.target ?? null);
  const target = targets.every((t) => t !== null) ? targets.reduce<number>((a, b) => a + (b ?? 0), 0) : null;
  return {
    subjects: session.sections.map((s) => {
      const meta = subjectMeta(s.subjectId);
      return { subjectId: meta.subjectId, name: meta.name, accent: meta.accent };
    }),
    weight: (_subjectId, questions) => 100 / Math.max(1, questions),
    mastery: profile.mastery,
    score: { value: score.total, max: session.sections.length * 100, target, targetLabel: `your target of ${target}`, targetShort: `Target ${target}` },
    unit: { one: "mark", many: "marks" },
  };
}

export function utmeCoachView(session: MockSession, profile: StudentProfile): CoachView | null {
  return buildCoachView(session, utmeCoachOptions(session, profile));
}

export function utmePaperName(session: Pick<MockSession, "kind">): string {
  return session.kind === "full" ? "UTME full mock" : session.kind === "diagnostic" ? "UTME diagnostic" : "UTME subject mock";
}

export const UTME_TREND_NOUN = { one: "mock", many: "mocks" };

/** This mock against the student's earlier mocks of the same kind and subjects. */
export async function utmeCoachTrend(profileId: string, session: MockSession): Promise<{ points: TrendPoint[]; reading: TrendReading }> {
  const points = trendFor(await listMocks(profileId), session, sameSubjects);
  return { points, reading: readTrend(points, UTME_TREND_NOUN) };
}

/** The timed drill the student's latest UTME mock calls for, while it is recent; null when its pacing was fine. */
export async function utmePacingDrill(profileId: string, profile: StudentProfile, today: string): Promise<PacingDrill | null> {
  const drill = latestPacingDrill(await listMocks(profileId), {
    today,
    view: (s) => utmeCoachView(s, profile),
    label: (s) => (s.kind === "diagnostic" ? "Your diagnostic" : "Your last mock"),
    examPace: () => UTME_PACE,
  });
  if (!drill || !profile.utme?.subjectIds.includes(drill.subjectId)) return null;
  return drillDoneOn(profile.utme.drills, drill.subjectId, today) ? { ...drill, doneToday: true } : drill;
}

/** The UTME hub's trend: the latest coached mock against the comparable ones before it, from the third on. */
export async function utmeHubTrend(profileId: string): Promise<{ sessionId: string; paperName: string; points: TrendPoint[]; reading: TrendReading } | null> {
  const found = hubTrend(await listMocks(profileId), sameSubjects);
  if (!found) return null;
  return { sessionId: found.latest.id, paperName: utmePaperName(found.latest), points: found.points, reading: readTrend(found.points, UTME_TREND_NOUN) };
}
