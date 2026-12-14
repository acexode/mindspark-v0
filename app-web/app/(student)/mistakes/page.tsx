import { NotebookOverview } from "@/features/mistakes/components/notebook-overview";
import { buildNotebookView } from "@/lib/server/mistakes/view";
import { readProfileOrDefault } from "@/lib/server/profile/store";

export const metadata = { title: "Mistakes notebook — Mindspark" };

export default async function MistakesPage() {
  const profile = await readProfileOrDefault();
  return <NotebookOverview view={buildNotebookView(profile)} />;
}
