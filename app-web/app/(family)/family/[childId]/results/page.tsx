import { notFound } from "next/navigation";
import { BackLink } from "@/features/family/components/back-link";
import { CardList } from "@/features/school-cards/components/card-list";
import { requireParentOf } from "@/lib/server/adults/access";
import { schoolOf } from "@/lib/server/family/facts";
import { cardsForParent } from "@/lib/server/school-cards/mine";

export const metadata = { title: "School results — Mindspark" };

export default async function ChildResultsPage({ params }: { params: Promise<{ childId: string }> }) {
  const { child, link } = await requireParentOf((await params).childId);
  const cards = await cardsForParent(child, link);
  if (!cards) notFound();
  const school = cards.length === 0 ? await schoolOf(child.id) : null;
  return (
    <section className="page fam fam-page">
      <BackLink href={`/family/${child.id}`}>{child.name}</BackLink>
      <header className="fam-head">
        <h1>School results</h1>
        <p>{cards.length > 0 ? `The report sheets ${child.name}'s school has published.` : school ? `${school.name} hasn't published any results for ${child.name} yet. They show here as soon as it does.` : `Report sheets show here when ${child.name} is on the list of a school that uses Mindspark, and it publishes them.`}</p>
      </header>
      {cards.length > 0 && <CardList cards={cards} at={`/family/${child.id}/results`} />}
    </section>
  );
}
