import "server-only";
import { catalogueCourses, scopeSubjectForStudent } from "@/lib/content/courses";
import { getGradingScales, gradingScale } from "@/lib/content/grading-scales";
import { getProgramme, getSubject } from "@/lib/content/loader";
import { buildSubjectOverview } from "@/lib/content/study-overview";
import { pendingResults } from "@/lib/domain/academic-planning/gpa";
import { plannerFactors, rankPriorities } from "@/lib/domain/academic-planning/priorities";
import type { AcademicsState, CourseOption, GradingScale } from "@/lib/domain/academic-planning/types";
import type { StudentProfile } from "@/lib/domain/student/types";

export function programmeCourses(profile: StudentProfile): CourseOption[] {
  return catalogueCourses(profile.classLevel, profile.programmeId).map(({ subject, year }) => ({
    courseId: subject.id,
    code: subject.courseCode ?? "",
    title: subject.name,
    units: subject.creditUnits ?? 0,
    semester: subject.semester ?? null,
    year: year ? Number(year.replace("Year", "")) : null,
  }));
}

/** The default scale follows the kind of institution: polytechnic programmes start on the polytechnic scale. */
export function defaultScaleId(profile: StudentProfile): string {
  const scales = getGradingScales();
  const programme = profile.programmeId ? getProgramme(profile.programmeId) : null;
  const kind = programme?.institutionType === "polytechnic" ? "polytechnic" : "university";
  return (scales.find((s) => s.institutionType === kind) ?? scales[0])?.id ?? "custom";
}

export function scaleOf(academics: AcademicsState | undefined, profile: StudentProfile): GradingScale | null {
  if (academics?.scaleId === "custom") return academics.customScale ?? null;
  return gradingScale(academics?.scaleId ?? defaultScaleId(profile)) ?? getGradingScales()[0] ?? null;
}

/** A known scale id, or "custom" with a scale attached. */
export function isUsableScale(scaleId: string, custom: GradingScale | undefined): boolean {
  return scaleId === "custom" ? custom !== undefined : gradingScale(scaleId) !== null;
}

/** Mastery (0–100) in the given Mindspark courses, for those the student has practised: the "room to improve" evidence. */
function masteryIn(profile: StudentProfile, ids: Iterable<string>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of new Set(ids)) {
    const subject = getSubject(id);
    if (!subject) continue;
    const overview = buildSubjectOverview(scopeSubjectForStudent(subject, profile.classLevel, profile.educationLevel), profile);
    // A course never practised has no evidence of strength: leave it to the expected grade or the middle guess.
    if (overview.answeredCount > 0) out[id] = overview.mastery.score;
  }
  return out;
}

/** For the GPA page: every course the student is enrolled on or has linked a result to. */
export function courseMasteryFor(profile: StudentProfile): Record<string, number> {
  const linked = (profile.academics?.semesters ?? []).flatMap((s) => s.results.flatMap((r) => (r.courseId ? [r.courseId] : [])));
  return masteryIn(profile, [...profile.selectedSubjectIds, ...linked]);
}

function linkedCourseMastery(profile: StudentProfile, academics: AcademicsState): Record<string, number> {
  return masteryIn(profile, pendingResults(academics.semesters).flatMap(({ result }) => (result.courseId ? [result.courseId] : [])));
}

/** What the planner should know from the GPA page: a weight and a short reason per linked course. */
export function academicPlannerPriorities(profile: StudentProfile): Record<string, { factor: number; note: string }> {
  if (profile.educationLevel !== "undergraduate" || !profile.academics) return {};
  const scale = scaleOf(profile.academics, profile);
  if (!scale) return {};
  const ranked = rankPriorities(profile.academics.semesters, scale, linkedCourseMastery(profile, profile.academics));
  const factors = plannerFactors(ranked);
  const out: Record<string, { factor: number; note: string }> = {};
  for (const p of ranked) {
    if (!p.courseId || factors[p.courseId] === undefined || out[p.courseId]) continue;
    const factor = factors[p.courseId];
    const note = factor >= 1.15 ? `${p.units} units with room to improve, so it counts for your CGPA.` : "";
    out[p.courseId] = { factor, note };
  }
  return out;
}
