import { SheetPage } from "@/features/school-results/components/sheet/sheet-page";
import { requireTeaching } from "@/lib/server/classes/require-teacher";
import { requireSheet } from "@/lib/server/school-results/access";

export const metadata = { title: "Class results — Mindspark" };

/** A class teacher's own class: which subjects are in, how everyone is doing, conduct and comments. */
export default async function OwnClassResultsPage({ params, searchParams }: { params: Promise<{ sheetId: string }>; searchParams: Promise<{ tab?: string }> }) {
  await requireTeaching();
  const { sheetId } = await params;
  const pass = await requireSheet(sheetId, "results");
  return <SheetPage pass={pass} asked={(await searchParams).tab} mode="class" at={`/teach/results/${sheetId}`} back={{ href: "/teach/results", words: "Results" }} className="page tch" />;
}
