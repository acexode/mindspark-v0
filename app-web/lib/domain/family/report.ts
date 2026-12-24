import type { ReportData } from "@/lib/domain/report/types";
import type { ParentSight } from "./sight";

/**
 * The progress report as one parent receives it. Every field is named, so something added to the student's own report later
 * doesn't reach a parent until somebody writes it here. Interview and viva practice (`vivas`) is never passed on. A
 * university student who shares the report but not their study days or results gets a report without them.
 */
export function reportForParent(data: ReportData, sight: ParentSight): ReportData | null {
  if (!sight.report) return null;
  return {
    studentName: data.studentName,
    classLabel: data.classLabel,
    levelLabel: data.levelLabel,
    undergraduate: data.undergraduate,
    today: data.today,
    subjects: data.subjects.map(({ id, name, accent, mastery, state, answered, practised, total }) => ({ id, name, accent, mastery, state, answered, practised, total })),
    overall: data.overall,
    startedCount: data.startedCount,
    answeredTotal: data.answeredTotal,
    streak: sight.studyDays ? data.streak : null,
    studyHours: sight.studyDays ? data.studyHours : null,
    activity: sight.studyDays ? data.activity : null,
    focus: data.focus,
    mistakesOpen: data.mistakesOpen,
    utme: data.utme,
    ssce: data.ssce,
    calibration: data.calibration ?? null,
    importedAt: data.importedAt ?? null,
    teachBack: data.teachBack ?? null,
    patterns: data.patterns ?? null,
    schoolResults: sight.results ? (data.schoolResults ?? null) : null,
    startingPoints: data.startingPoints ?? [],
  };
}
