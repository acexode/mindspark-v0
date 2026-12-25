import { isIgcse } from "@/lib/domain/student/curriculum";
import { NotebookOverview } from "@/features/mistakes/components/notebook-overview";
import { NotebookTabs } from "@/features/mistakes/components/patterns/notebook-tabs";
import { withoutRunningTest } from "@/lib/server/classes/held-back";
import { patternsNeedingWork } from "@/lib/server/misconceptions/view";
import { buildNotebookView } from "@/lib/server/mistakes/view";
import { readProfileOrDefault } from "@/lib/server/profile/store";

export const metadata = { title: "Mistakes notebook — Mindspark" };

export default async function MistakesPage() {
  const profile = await readProfileOrDefault();
  return <NotebookOverview places={isIgcse(profile) ? "practice, a quiz or a lesson" : "practice, a quiz, a lesson or UTME prep"} view={buildNotebookView(await withoutRunningTest(profile))} tabs={<NotebookTabs active="questions" patternsDue={patternsNeedingWork(profile)} />} />;
}
