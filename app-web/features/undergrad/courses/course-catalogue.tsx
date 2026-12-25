import { SavedShortcut } from "@/features/offline/components/saved-links";
import { savesForOffline } from "@/lib/server/mode";
import { catalogueCourses } from "@/lib/content/courses";
import { subjectHref } from "@/lib/content/navigation";
import type { StudentProfile } from "@/lib/domain/student/types";
import { courseCompletion } from "../lib/course-stats";
import { CatalogueGrid, type CatalogueRow } from "./catalogue-grid";

/** Every course on the programme, whichever year it belongs to. Enrolled courses lead, then the rest by year. */
export function CourseCatalogue({ profile }: { profile: StudentProfile }) {
  const courses = catalogueCourses(profile.classLevel, profile.programmeId);

  const rows: CatalogueRow[] = courses
    .map(({ subject, year, yearOffset }) => {
      const enrolled = profile.selectedSubjectIds.includes(subject.id);
      return {
        id: subject.id,
        code: subject.courseCode ?? null,
        name: subject.name,
        units: subject.creditUnits ?? null,
        topics: subject.topics.length,
        accent: subject.accentColor,
        href: subjectHref(subject),
        enrolled,
        percent: enrolled ? courseCompletion(subject, profile.mastery).percent : 0,
        semester: subject.semester ?? null,
        yearLabel: year ? year.replace("Year", "Year ") : null,
        yearOffset,
      };
    })
    .sort((a, b) => Number(b.enrolled) - Number(a.enrolled));

  const eyebrow = [profile.programme, profile.classLevel.replace("Year", "Year ")].filter(Boolean).join(" · ");

  return (
    <section className="page">
      <header className="page-header">
        <div>
          <span className="eyebrow">{eyebrow || "Courses"}</span>
          <h1>Courses</h1>
          <p>Every course on your programme, whichever year it belongs to. Enrol in what you are taking.</p>
        </div>
        {savesForOffline() && <SavedShortcut />}
      </header>
      <CatalogueGrid rows={rows} />
    </section>
  );
}
