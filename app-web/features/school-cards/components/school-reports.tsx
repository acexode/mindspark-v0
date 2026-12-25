import Link from "next/link";
import type { Route } from "next";
import type { MyCard } from "@/lib/domain/school-cards/types";
import { CardList } from "./card-list";

/** On a child's own page: the newest report sheet, and the way to the others. */
export function SchoolReports({ cards, childId }: { cards: MyCard[]; childId: string }) {
  if (cards.length === 0) return null;
  const at = `/family/${childId}/results`;
  return (
    <section className="fam-section">
      <h2>Report sheets from the school</h2>
      <CardList cards={cards.slice(0, 1)} at={at} />
      {cards.length > 1 && (
        <p>
          <Link href={at as Route}>See all {cards.length}</Link>
        </p>
      )}
    </section>
  );
}
