import { NotebookOverview } from "@/features/mistakes/components/notebook-overview";
import { NotebookTabs } from "@/features/mistakes/components/patterns/notebook-tabs";
import { withoutRunningTest } from "@/lib/server/classes/held-back";
import { patternsNeedingWork } from "@/lib/server/misconceptions/view";
import { buildNotebookView } from "@/lib/server/mistakes/view";
import { readProfileOrDefault } from "@/lib/server/profile/store";

export const metadata = { title: "Mistakes notebook — Mindspark" };

export default async function MistakesPage() {
  const profile = await readProfileOrDefault();
  return <NotebookOverview view={buildNotebookView(await withoutRunningTest(profile))} tabs={<NotebookTabs active="questions" patternsDue={patternsNeedingWork(profile)} />} />;
}
