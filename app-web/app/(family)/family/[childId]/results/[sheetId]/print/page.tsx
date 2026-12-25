import { notFound } from "next/navigation";
import { BackLink } from "@/features/family/components/back-link";
import { PaperCopy } from "@/features/school-cards/components/paper-copy";
import { requireParentOf } from "@/lib/server/adults/access";
import { cardsForParent, faceOf } from "@/lib/server/school-cards/mine";

export const metadata = { title: "Report sheet to print — Mindspark" };

export default async function PrintChildResultPage({ params }: { params: Promise<{ childId: string; sheetId: string }> }) {
  const { childId, sheetId } = await params;
  const { child, link } = await requireParentOf(childId);
  const mine = (await cardsForParent(child, link))?.find((c) => c.sheetId === sheetId);
  if (!mine) notFound();
  return (
    <section className="page rc-print">
      <PaperCopy card={mine.card} face={await faceOf(mine)} back={<BackLink href={`/family/${child.id}/results/${sheetId}`}>Back to the results</BackLink>} />
    </section>
  );
}
