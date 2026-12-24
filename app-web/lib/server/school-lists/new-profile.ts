import "server-only";
import { getCountry } from "@/lib/content/countries";
import { filterSubjectForClass } from "@/lib/content/class-visibility";
import { getSubject } from "@/lib/content/loader";
import { DEFAULT_STUDENT_PROFILE, type StudentProfile } from "@/lib/domain/student/types";
import type { SchoolClass, SchoolStudent } from "@/lib/domain/schools/types";
import type { SchoolRepo } from "@/lib/server/schools/repo";

/**
 * The profile a school-made account starts with. The school already told us the name, the class and what the class is
 * taught, so the student is asked for none of it. The subjects are the class's own; a class with none set yet gets the
 * school's. Only one with no lessons at all still has to choose, on the ordinary first pages.
 */
export async function firstProfile(repo: SchoolRepo, student: Pick<SchoolStudent, "name">, klass: SchoolClass): Promise<StudentProfile> {
  const [school, teaching] = await Promise.all([repo.school(), repo.teaching({ classId: klass.id })]);
  const levels = getCountry(school?.country).classes.map((c) => c.id);
  const withLessons = (keys: readonly string[] | null) => [
    ...new Set(
      (school?.subjects ?? []).flatMap((s) => {
        const subject = s.subjectId && (!keys || keys.includes(s.key)) ? getSubject(s.subjectId) : null;
        return subject && filterSubjectForClass(subject, klass.level).topics.length > 0 ? [subject.id] : [];
      }),
    ),
  ];
  const taught = withLessons(teaching.map((t) => t.subjectKey));
  const selectedSubjectIds = taught.length > 0 ? taught : withLessons(null);
  const older = levels.indexOf(klass.level) >= levels.length / 2;
  return { ...DEFAULT_STUDENT_PROFILE, preferredName: student.name, educationLevel: "secondary", classLevel: klass.level, ageBand: older ? "14-16" : "12-13", selectedSubjectIds, onboarded: selectedSubjectIds.length > 0 };
}
