import { redirect } from "next/navigation";
import { ResultsWorkspace } from "@/features/academics/components/results-workspace";
import { UtmeLinkCard } from "@/features/academics/components/utme-link";
import type { TermResultsState } from "@/lib/domain/academic-planning/types";
import { ssceTargetsView, studentSubjects, utmeLink } from "@/lib/server/academics/results";
import { readProfileOrDefault } from "@/lib/server/profile/store";

export const metadata = { title: "School results — Mindspark" };
export const dynamic = "force-dynamic";

export default async function ResultsPage() {
  const profile = await readProfileOrDefault();
  if (profile.educationLevel === "undergraduate") redirect("/gpa");

  const initial: TermResultsState = profile.termResults ?? { terms: [], updatedAt: "" };
  const ssce = ssceTargetsView(profile);
  const utme = utmeLink(profile);

  return (
    <section className="page acad">
      <header className="acad-head">
        <div>
          <span className="eyebrow">School results{ssce ? " · WAEC and NECO targets" : ""}</span>
          <h1>{ssce ? "Your term results, and the grades you are aiming for" : "Your term results, term by term"}</h1>
          <p>
            Type in your report card scores to see your average and which subjects are rising or slipping.
            {ssce ? " For WAEC and NECO, pick a grade in each subject and see what it takes." : ""}
          </p>
        </div>
      </header>
      <ResultsWorkspace initial={initial} subjects={studentSubjects(profile)} classLevel={profile.classLevel} ssce={ssce}>
        {utme && <UtmeLinkCard link={utme} />}
      </ResultsWorkspace>
    </section>
  );
}
