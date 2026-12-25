import { curriculumOf, curriculumOfClass, type Curriculum } from "@/lib/domain/student/curriculum";
import type { StudentProfile } from "@/lib/domain/student/types";
import type { Subject } from "./schema";

/** The curriculum a school subject is written for, from the exam boards it names. */
export const curriculumOfSubject = (subject: Pick<Subject, "curricula">): Curriculum => (subject.curricula.includes("Cambridge") ? "igcse" : "nigerian");

/** Whether what hangs off a subject (practicals, constructions) is for this student. University courses are open to all of theirs. */
export function subjectSuits(subject: Pick<Subject, "level" | "curricula">, profile: Pick<StudentProfile, "classLevel">): boolean {
  return subject.level === "undergraduate" || curriculumOfSubject(subject) === curriculumOf(profile);
}

/** The items written for a class of this student's curriculum. */
export const inCurriculum = <T extends { classLevel: string }>(items: readonly T[], profile: Pick<StudentProfile, "classLevel">): T[] =>
  items.filter((item) => curriculumOfClass(item.classLevel) === curriculumOf(profile));
