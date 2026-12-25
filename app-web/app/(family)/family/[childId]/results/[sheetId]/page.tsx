import { notFound } from "next/navigation";
import { BackLink } from "@/features/family/components/back-link";
import { CardReading } from "@/features/school-cards/components/card-reading";
import { requireParentOf } from "@/lib/server/adults/access";
import { cardsForParent, faceOf, topicsBehind } from "@/lib/server/school-cards/mine";
import { siteAddress } from "@/lib/server/school-lists/slip-classes";

export const metadata = { title: "Report sheet — Mindspark" };

export default async function ChildResultPage({ params }: { params: Promise<{ childId: string; sheetId: string }> }) {
  const { childId, sheetId } = await params;
  const { child, link } = await requireParentOf(childId);
  const cards = await cardsForParent(child, link);
  const i = cards?.findIndex((c) => c.sheetId === sheetId) ?? -1;
  const mine = cards?.[i];
  if (!mine) notFound();
  const at = `/family/${child.id}/results`;
  return (
    <section className="page fam fam-page rc-read">
      <BackLink href={at}>School results</BackLink>
      <CardReading
        mine={mine}
        before={cards?.[i + 1]?.card}
        reader={{ kind: "parent", name: child.name }}
        behind={i === 0 ? topicsBehind(mine.card, child.profile) : []}
        site={await siteAddress()}
        timeZone={(await faceOf(mine)).timeZone}
        printAt={`${at}/${sheetId}/print`}
      />
    </section>
  );
}
