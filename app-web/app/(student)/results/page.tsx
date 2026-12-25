import { redirect } from "next/navigation";
import { ResultsWorkspace } from "@/features/academics/components/results-workspace";
import { CardList } from "@/features/school-cards/components/card-list";
import { UtmeLinkCard } from "@/features/academics/components/utme-link";
import type { TermResultsState } from "@/lib/domain/academic-planning/types";
import { ssceTargetsView, studentSubjects, utmeLink } from "@/lib/server/academics/results";
import { publishedTerms } from "@/lib/server/school-cards/mine";
import { myOwnCards } from "@/lib/server/school-cards/student";
import { readProfileOrDefault } from "@/lib/server/profile/store";

export const metadata = { title: "School results — Mindspark" };
export const dynamic = "force-dynamic";

export default async function ResultsPage() {
  const profile = await readProfileOrDefault();
  if (profile.educationLevel === "undergraduate") redirect("/gpa");

  const cards = (await myOwnCards())?.cards ?? [];
  // The browser edits only what the student types. The school's cards are read here and never sent back.
  const { terms = [], ssceTargets, updatedAt = "" } = profile.termResults ?? {};
  const initial: TermResultsState = { terms, ssceTargets, updatedAt };
  const ssce = ssceTargetsView(profile);
  const utme = utmeLink(profile);

  return (
    <section className="page acad">
      <header className="acad-head">
        <div>
          <span className="eyebrow">School results{ssce ? " · WAEC and NECO targets" : ""}</span>
          <h1>{ssce ? "Your term results, and the grades you are aiming for" : "Your term results, term by term"}</h1>
          <p>
            {cards.length > 0 ? "What your school publishes shows here by itself. Type in any other terms to see which subjects are rising or slipping." : "Type in your report card scores to see your average and which subjects are rising or slipping."}
            {ssce ? " For WAEC and NECO, pick a grade in each subject and see what it takes." : ""}
          </p>
        </div>
      </header>
      {cards.length > 0 && (
        <section className="acad-section" aria-labelledby="from-school">
          <div className="acad-section__head">
            <div>
              <h2 id="from-school">From your school</h2>
              <p>Only the school can change these. They stay with you if you change school.</p>
            </div>
          </div>
          <CardList cards={cards} at="/results" />
        </section>
      )}
      <ResultsWorkspace published={publishedTerms(cards).terms} initial={initial} subjects={studentSubjects(profile)} classLevel={profile.classLevel} ssce={ssce}>
        {utme && <UtmeLinkCard link={utme} />}
      </ResultsWorkspace>
    </section>
  );
}
