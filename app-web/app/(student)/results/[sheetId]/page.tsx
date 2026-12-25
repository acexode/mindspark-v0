import { notFound } from "next/navigation";
import { BackLink } from "@/features/family/components/back-link";
import { CardReading } from "@/features/school-cards/components/card-reading";
import { faceOf, topicsBehind } from "@/lib/server/school-cards/mine";
import { myOwnCards } from "@/lib/server/school-cards/student";

export const metadata = { title: "Report sheet — Mindspark" };
export const dynamic = "force-dynamic";

export default async function MyResultPage({ params }: { params: Promise<{ sheetId: string }> }) {
  const { sheetId } = await params;
  const me = await myOwnCards();
  const i = me?.cards.findIndex((c) => c.sheetId === sheetId) ?? -1;
  const mine = me?.cards[i];
  if (!me || !mine) notFound();
  return (
    <section className="page fam fam-page rc-read">
      <BackLink href="/results">Results</BackLink>
      <CardReading mine={mine} before={me.cards[i + 1]?.card} reader={{ kind: "student" }} behind={i === 0 ? topicsBehind(mine.card, me.profile) : []} site={null} timeZone={(await faceOf(mine)).timeZone} printAt={`/results/${sheetId}/print`} />
    </section>
  );
}
