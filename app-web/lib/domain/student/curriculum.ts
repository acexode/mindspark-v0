import { SECONDARY_CLASS_LEVELS, UNDERGRADUATE_CLASS_LEVELS, type ExamTarget, type StudentProfile } from "./types";

/**
 * Which curriculum a student follows, worked out from their class and never stored: a student in "IGCSE1" follows
 * Cambridge IGCSE and everyone else the Nigerian one (JSS, SS and university). A curriculum is not a country, because
 * schools in Nigeria teach IGCSE too. Ask here instead of testing a class name.
 */
export type Curriculum = "nigerian" | "igcse";

type HasClass = Pick<StudentProfile, "classLevel">;

export const curriculumOfClass = (classLevel: string): Curriculum => (/^IGCSE\d$/.test(classLevel) ? "igcse" : "nigerian");
export const curriculumOf = (profile: HasClass): Curriculum => curriculumOfClass(profile.classLevel);
export const isIgcse = (profile: HasClass): boolean => curriculumOf(profile) === "igcse";

/** The school classes of one curriculum, youngest first. */
export const schoolClassesOf = (curriculum: Curriculum): string[] => SECONDARY_CLASS_LEVELS.filter((c) => curriculumOfClass(c) === curriculum);

/** The classes on the same ladder as this one: a student's own curriculum at school, or the years of university. */
export function classLadder(classLevel: string): string[] {
  return (UNDERGRADUATE_CLASS_LEVELS as readonly string[]).includes(classLevel) ? [...UNDERGRADUATE_CLASS_LEVELS] : schoolClassesOf(curriculumOfClass(classLevel));
}

const EXAMS: Record<Curriculum, ExamTarget[]> = { nigerian: ["WAEC", "NECO", "JAMB"], igcse: ["IGCSE"] };
export const examTargetsOf = (curriculum: Curriculum): readonly ExamTarget[] => EXAMS[curriculum];

/** The targets that belong to this class's curriculum. "none" when nothing is left, which is how a profile says so. */
export function targetsFor(classLevel: string, targets: readonly ExamTarget[]): ExamTarget[] {
  const allowed = examTargetsOf(curriculumOfClass(classLevel));
  const kept = targets.filter((t) => allowed.includes(t));
  return kept.length > 0 ? kept : ["none"];
}

/** A target as a student reads it. */
export const examLabel = (target: ExamTarget): string => (target === "IGCSE" ? "Cambridge IGCSE" : target);

/** The choice as sign-up, onboarding and Profile put it. */
export const CURRICULA: ReadonlyArray<{ id: Curriculum; title: string; hint: string; startClass: string }> = [
  { id: "nigerian", title: "Nigerian curriculum", hint: "JSS and SS classes", startClass: "SS2" },
  { id: "igcse", title: "Cambridge IGCSE", hint: "Taught in many countries, usually over two years", startClass: "IGCSE1" },
];

/** What schools call the two IGCSE years. */
export const IGCSE_YEARS_HINT = "Schools also call these Year 10 and Year 11, or Grade 9 and Grade 10.";
