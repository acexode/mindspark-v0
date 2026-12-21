import "server-only";
import { getSubject } from "@/lib/content/loader";
import { getSsceContent } from "@/lib/content/ssce";
import { MIN_EVIDENCE } from "@/lib/domain/ssce/estimate";
import type { GradeBand } from "@/lib/domain/ssce/types";
import type { StudentProfile } from "@/lib/domain/student/types";
import { gradeBands, hubView } from "@/lib/server/ssce/service";
import { ssceEligible } from "@/lib/server/ssce/access";
import { utmeEligible } from "@/lib/server/utme/access";
import { overview as utmeOverview } from "@/lib/server/utme/service";

/** One WAEC/NECO subject as the results page needs it: the student's current evidence, nothing else. */
export interface SsceTargetSubject {
  subjectId: string;
  name: string;
  accent: string;
  slug: string;
  objective: { percent: number; answered: number } | null;
  answersToEstimate: number;
  theoryAverage: number | null;
  objectiveShare: number;
}

export interface SsceTargetsView {
  bands: GradeBand[];
  creditGrade: string;
  subjects: SsceTargetSubject[];
}

export interface StudentSubjectOption {
  subjectId: string;
  name: string;
}

/** The subjects the student studies here, for the term-results picker. */
export function studentSubjects(profile: StudentProfile): StudentSubjectOption[] {
  return profile.selectedSubjectIds.flatMap((id) => {
    const s = getSubject(id);
    return s ? [{ subjectId: id, name: s.name }] : [];
  });
}

/**
 * WAEC/NECO targets for SS2 and SS3: the subjects they take (or every offered one if none match), with the same
 * objective estimate and theory average the WAEC/NECO page shows. Null for anyone else.
 */
export function ssceTargetsView(profile: StudentProfile): SsceTargetsView | null {
  if (!ssceEligible(profile)) return null;
  const exam = getSsceContent().exam;
  if (!exam) return null;
  const views = hubView(profile);
  const mine = views.filter((v) => v.enrolled);
  const { bands, creditGrade } = gradeBands();
  return {
    bands,
    creditGrade,
    subjects: (mine.length > 0 ? mine : views).map((v) => ({
      subjectId: v.subjectId,
      name: v.shortName,
      accent: v.accent,
      slug: v.slug,
      objective: v.estimate.enough ? { percent: v.estimate.percent, answered: v.estimate.answered } : null,
      answersToEstimate: Math.max(0, MIN_EVIDENCE - v.estimate.answered),
      theoryAverage: v.theory.average,
      objectiveShare: v.exam.objectiveShare ?? exam.objectiveShare,
    })),
  };
}

/** The UTME link: the existing prediction is the target there, so this only points to it. */
export type UtmeLink = { kind: "setup" } | { kind: "early"; answers: number } | { kind: "range"; low: number; high: number };

/** Same bar as the report: no range is shown before about 20 answers. */
const UTME_MIN_EVIDENCE = 20;

export function utmeLink(profile: StudentProfile): UtmeLink | null {
  if (!utmeEligible(profile)) return null;
  const view = utmeOverview(profile);
  if (!view) return { kind: "setup" };
  const answers = view.prediction.subjects.reduce((n, s) => n + s.evidence, 0);
  if (answers < UTME_MIN_EVIDENCE) return { kind: "early", answers };
  return { kind: "range", low: view.prediction.total.low, high: view.prediction.total.high };
}
