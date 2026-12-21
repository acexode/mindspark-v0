import { redirect } from "next/navigation";
import { getGradingScales } from "@/lib/content/grading-scales";
import { getProgramme } from "@/lib/content/loader";
import { GpaWorkspace } from "@/features/academics/components/gpa-workspace";
import type { AcademicsState } from "@/lib/domain/academic-planning/types";
import { courseMasteryFor, defaultScaleId, programmeCourses } from "@/lib/server/academics/service";
import { readProfileOrDefault } from "@/lib/server/profile/store";

export const metadata = { title: "GPA and targets — Mindspark" };
export const dynamic = "force-dynamic";

export default async function GpaPage() {
  const profile = await readProfileOrDefault();
  if (profile.educationLevel !== "undergraduate") redirect("/results");

  const programme = profile.programmeId ? getProgramme(profile.programmeId) : null;
  const initial: AcademicsState = profile.academics ?? { scaleId: defaultScaleId(profile), semesters: [], updatedAt: "" };

  return (
    <section className="page acad">
      <header className="acad-head">
        <div>
          <span className="eyebrow">Results · CGPA</span>
          <h1>Your CGPA, and what it takes from here</h1>
          <p>Enter your results as they come out. Mindspark works out your GPA, CGPA and class, what you need for the class you want, and which courses deserve the most study time.</p>
        </div>
      </header>
      <GpaWorkspace
        initial={initial}
        scales={getGradingScales()}
        courses={programmeCourses(profile)}
        programmeName={programme?.shortName ?? null}
        durationYears={programme?.durationYears ?? null}
        mastery={courseMasteryFor(profile)}
      />
    </section>
  );
}
