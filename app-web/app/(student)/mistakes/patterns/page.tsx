import { NotebookTabs } from "@/features/mistakes/components/patterns/notebook-tabs";
import { PatternsOverview } from "@/features/mistakes/components/patterns/patterns-overview";
import { buildPatternsView, patternsNeedingWork } from "@/lib/server/misconceptions/view";
import { readProfileOrDefault } from "@/lib/server/profile/store";

export const metadata = { title: "Patterns — Mistakes notebook — Mindspark" };
export const dynamic = "force-dynamic";

export default async function PatternsPage() {
  const profile = await readProfileOrDefault();
  const view = buildPatternsView(profile);
  const due = patternsNeedingWork(profile);
  return (
    <section className="page mistakes">
      <header className="page-header">
        <div>
          <span className="eyebrow">Mistakes notebook</span>
          <h1>The patterns behind your mistakes</h1>
          <p>
            Some mistakes are one-offs. Others are a habit that shows up again and again. When the same kind of slip appears on
            different questions, we check it with three quick questions and, if it is real, help you fix it for good.
          </p>
        </div>
      </header>
      <NotebookTabs active="patterns" patternsDue={due} />
      <PatternsOverview view={view} />
    </section>
  );
}
