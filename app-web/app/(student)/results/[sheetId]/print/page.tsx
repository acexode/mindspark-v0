import { notFound } from "next/navigation";
import { BackLink } from "@/features/family/components/back-link";
import { PaperCopy } from "@/features/school-cards/components/paper-copy";
import { faceOf } from "@/lib/server/school-cards/mine";
import { myOwnCards } from "@/lib/server/school-cards/student";

export const metadata = { title: "Report sheet to print — Mindspark" };
export const dynamic = "force-dynamic";

export default async function PrintMyResultPage({ params }: { params: Promise<{ sheetId: string }> }) {
  const { sheetId } = await params;
  const mine = (await myOwnCards())?.cards.find((c) => c.sheetId === sheetId);
  if (!mine) notFound();
  return (
    <section className="page rc-print">
      <PaperCopy card={mine.card} face={await faceOf(mine)} back={<BackLink href={`/results/${sheetId}`}>Back to the results</BackLink>} />
    </section>
  );
}
