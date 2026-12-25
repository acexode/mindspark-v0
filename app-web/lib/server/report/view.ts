import "server-only";
import { classLevelName } from "@/lib/domain/classes/labels";
import { isIgcse } from "@/lib/domain/student/curriculum";
import { getSubject, getSubjects, getSubtopic } from "@/lib/content/loader";
import { teachBackSummary } from "@/lib/domain/report/teach-back";
import { patternsSummary } from "@/lib/domain/report/patterns";
import { readMisconceptionMap } from "@/lib/domain/misconceptions/summary";
import { getMisconception } from "@/lib/content/loader";
import { scopeSubjectForStudent } from "@/lib/content/courses";
import { buildSubjectOverview } from "@/lib/content/study-overview";
import { activitySummary, overallMastery, pickFocusTopics, type FocusCandidate } from "@/lib/domain/report/summary";
import type { ReportData, SsceReport, UtmeReport } from "@/lib/domain/report/types";
import { firstStop, placeAll } from "@/lib/domain/placement/place";
import { PLACEMENT_CLASSES, readPlacement } from "@/lib/domain/placement/state";
import type { StartingPoint } from "@/lib/domain/report/starting-points";
import { tracksFor } from "@/lib/server/placement/service";
import type { Subject } from "@/lib/content/schema";
import { localDate, studyStreak } from "@/lib/domain/student/activity";
import type { StudentProfile } from "@/lib/domain/student/types";
import type { Calibration } from "@/lib/domain/confidence/calibration";
import { hubView } from "@/lib/server/ssce/service";
import { schoolResultsLine, type PublishedTerms } from "@/lib/domain/academic-planning/summary";
import { scaleOf } from "@/lib/server/academics/service";
import { overview as utmeOverview } from "@/lib/server/utme/service";

/** Below this many answers a prediction is not shown; the same bar as the UTME page uses to call it an estimate. */
const UTME_MIN_EVIDENCE = 20;

export function utmeSection(profile: StudentProfile, today: string): UtmeReport | null {
  if (isIgcse(profile)) return null;
  const view = utmeOverview(profile, today);
  if (!view) return null;
  const evidence = view.prediction.subjects.reduce((n, s) => n + s.evidence, 0);
  return {
    enough: evidence >= UTME_MIN_EVIDENCE,
    evidence,
    ...view.prediction.total,
    outOf: view.subjects.length * 100,
    daysToExam: view.daysToExam,
    subjects: view.prediction.subjects.map((s) => ({
      name: getSubject(s.subjectId)?.name ?? s.subjectId,
      low: s.low,
      mid: s.mid,
      high: s.high,
    })),
  };
}

/** Only the subjects the student has actually started: a list of untouched subjects is not a result. */
export function ssceSection(profile: StudentProfile): SsceReport | null {
  if (!profile.ssce || isIgcse(profile)) return null;
  const subjects = hubView(profile)
    .filter((v) => v.estimate.answered > 0 || v.theory.attempted > 0)
    .map((v) => ({
      name: v.shortName,
      percent: v.estimate.percent,
      grade: v.grade.grade,
      credit: v.credit,
      answered: v.estimate.answered,
      enough: v.estimate.enough,
    }));
  return subjects.length > 0 ? { subjects } : null;
}

/** Where the placement check started the student, worked out again from their answers so the lesson names are current. */
function startingPoints(profile: StudentProfile, subjects: readonly Subject[]): StartingPoint[] {
  if (!PLACEMENT_CLASSES.includes(profile.classLevel)) return [];
  const state = readPlacement(profile.placement);
  return subjects.flatMap((subject) => {
    const result = state[subject.id]?.result;
    if (!result) return [];
    const places = placeAll(tracksFor(subject, result.classLevel), result.answers);
    return [{ subject: subject.name, lesson: firstStop(places)?.stop.name ?? null, fromBeginning: places.every((p) => p.start === 0), at: result.at }];
  });
}

/**
 * Everything on the report, derived from the profile on read, never stored. Pure given the content on disk:
 * the parent view will call this once per linked child. The confidence calibration comes from the evidence log,
 * which the caller reads (`readCalibration`), and `published` from the school's cards (`publishedTerms`), so this stays
 * free of I/O.
 */
export function buildReport(profile: StudentProfile, today = localDate(), calibration: Calibration | null = null, published: PublishedTerms | null = null): ReportData {
  const undergraduate = profile.educationLevel === "undergraduate";
  const chosen =
    profile.selectedSubjectIds.length > 0
      ? profile.selectedSubjectIds.map((id) => getSubject(id)).filter((s) => s !== null)
      : getSubjects(profile.educationLevel);
  const subjects = chosen.map((subject) => scopeSubjectForStudent(subject, profile.classLevel, profile.educationLevel));
  const overviews = subjects.map((subject) => buildSubjectOverview(subject, profile));

  const candidates: FocusCandidate[] = overviews.flatMap((o) =>
    o.topics.map((t) => ({ subjectName: o.name, topicName: t.name, mastery: t.mastery, practised: t.practisedSubtopicCount })),
  );
  const studyMinutes = Object.values(profile.studyMinutes).reduce((sum, m) => sum + m, 0);

  return {
    studentName: profile.preferredName,
    classLabel: classLevelName(profile.classLevel),
    levelLabel: undergraduate ? ["University", profile.programme, profile.institution].filter(Boolean).join(" · ") : "Secondary school",
    undergraduate,
    today,
    subjects: overviews.map((o) => ({
      id: o.id,
      name: o.label,
      accent: o.accent,
      mastery: o.mastery.score,
      // Answered but still at 0% is engagement, not "not started" (the Progress page says the same).
      state: o.answeredCount > 0 && o.mastery.state === "not_started" ? "exploring" : o.mastery.state,
      answered: o.answeredCount,
      practised: o.practisedSubtopicCount,
      total: o.subtopicCount,
    })),
    overall: overallMastery(overviews.map((o) => o.mastery.score)),
    startedCount: overviews.filter((o) => o.answeredCount > 0).length,
    answeredTotal: overviews.reduce((n, o) => n + o.answeredCount, 0),
    streak: studyStreak(profile.activity, today),
    studyHours: undergraduate && studyMinutes > 0 ? Math.round((studyMinutes / 60) * 10) / 10 : null,
    activity: activitySummary(profile.activity, today),
    focus: pickFocusTopics(candidates),
    mistakesOpen: profile.mistakes?.items.length ?? 0,
    utme: utmeSection(profile, today),
    ssce: ssceSection(profile),
    calibration,
    importedAt: profile.imports?.at(-1)?.at ?? null,
    startingPoints: startingPoints(profile, chosen),
    schoolResults: schoolResultsLine({
      academics: undergraduate ? profile.academics : undefined,
      termResults: undergraduate ? undefined : profile.termResults,
      published: undergraduate ? null : published,
      scale: undergraduate && profile.academics ? scaleOf(profile.academics, profile) : null,
    }),
    teachBack: teachBackSummary(profile.teachBack, (id) => getSubtopic(id)?.subtopic.name ?? null),
    patterns: patternsSummary(readMisconceptionMap(profile.misconceptions), (id) => getMisconception(id)?.name ?? null),
  };
}
