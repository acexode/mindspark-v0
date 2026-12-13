import "server-only";
import { getSubject } from "@/lib/content/loader";
import { getSsceContent, readySsceSubjects } from "@/lib/content/ssce";
import type { SsceExamSubject } from "@/lib/content/ssce-schema";
import { objectiveEstimate, type ObjectiveEstimate } from "@/lib/domain/ssce/estimate";
import { gradeFor, isCredit } from "@/lib/domain/ssce/grades";
import { summariseTheory, type TheorySummary } from "@/lib/domain/ssce/theory";
import type { GradeBand, SsceMockSummary } from "@/lib/domain/ssce/types";
import type { StudentProfile } from "@/lib/domain/student/types";
import { objectivePool, theoryPool } from "./bank";
import { ssceStateOf } from "./record";

export interface SsceSubjectMeta {
  subjectId: string;
  name: string;
  /** The course name ("Mathematics"), shorter than the paper's ("General Mathematics"). */
  shortName: string;
  slug: string;
  accent: string;
  icon: string;
  exam: SsceExamSubject;
}

export function ssceSubjectMeta(exam: SsceExamSubject): SsceSubjectMeta {
  const subject = getSubject(exam.subjectId);
  return {
    subjectId: exam.subjectId,
    name: exam.displayName,
    shortName: subject?.name ?? exam.displayName,
    slug: exam.subjectId.split(".").pop() ?? exam.subjectId,
    accent: subject?.accentColor ?? "#3D3FD6",
    icon: subject?.icon ?? "Book",
    exam,
  };
}

/** A route's [subject] segment is the subject id's last part ("sec.physics" → "physics"). */
export function subjectFromSlug(slug: string): SsceSubjectMeta | null {
  const exam = readySsceSubjects().find((s) => s.subjectId.split(".").pop() === slug);
  return exam ? ssceSubjectMeta(exam) : null;
}

export function lineIdsOf(subjectId: string): string[] {
  const syllabus = getSsceContent().syllabi.get(subjectId);
  return syllabus ? syllabus.sections.flatMap((s) => s.lines.map((l) => l.id)) : [];
}

export interface SsceSubjectView extends SsceSubjectMeta {
  estimate: ObjectiveEstimate;
  grade: GradeBand;
  credit: boolean;
  theory: TheorySummary;
  theoryCount: number;
  objectiveCount: number;
  lastMock: SsceMockSummary | null;
  /** The student already takes this subject in Mindspark. */
  enrolled: boolean;
}

export function gradeBands(): { bands: GradeBand[]; creditGrade: string } {
  const exam = getSsceContent().exam;
  return { bands: exam?.grades ?? [{ grade: "F9", min: 0, label: "Fail" }], creditGrade: exam?.creditGrade ?? "C6" };
}

export function subjectView(profile: StudentProfile, meta: SsceSubjectMeta): SsceSubjectView {
  const state = ssceStateOf(profile);
  const { bands, creditGrade } = gradeBands();
  const estimate = objectiveEstimate(lineIdsOf(meta.subjectId), state.lineStats);
  const grade = gradeFor(estimate.percent, bands);
  return {
    ...meta,
    estimate,
    grade,
    credit: isCredit(grade.grade, bands, creditGrade),
    theory: summariseTheory(state.theory, meta.subjectId),
    theoryCount: theoryPool(meta.subjectId).length,
    objectiveCount: objectivePool(meta.subjectId).length,
    lastMock: state.mocks.find((m) => m.subjectId === meta.subjectId) ?? null,
    enrolled: profile.selectedSubjectIds.includes(meta.subjectId),
  };
}

/** Every offered subject, the student's own first, then in exam.json order. */
export function hubView(profile: StudentProfile): SsceSubjectView[] {
  const views = readySsceSubjects().map((exam) => subjectView(profile, ssceSubjectMeta(exam)));
  return [...views.filter((v) => v.enrolled), ...views.filter((v) => !v.enrolled)];
}
