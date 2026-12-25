import { SheetPage } from "@/features/school-results/components/sheet/sheet-page";
import { requireSheet } from "@/lib/server/school-results/access";
import { requireSchool } from "@/lib/server/schools/access";

export const metadata = { title: "Class results — Mindspark" };

/** One class's results, for an administrator: look, comment as head, approve, publish. */
export default async function ClassResultsPage({ params, searchParams }: { params: Promise<{ schoolId: string; sheetId: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { schoolId, sheetId } = await params;
  await requireSchool(schoolId, "admin");
  const pass = await requireSheet(sheetId, "decide", { schoolId });
  const at = `/school/${schoolId}/results`;
  return <SheetPage pass={pass} asked={(await searchParams).tab} mode="head" at={`${at}/${sheetId}`} back={{ href: at, words: "Results" }} className="page tch sch" />;
}
