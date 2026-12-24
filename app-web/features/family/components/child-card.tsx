import Link from "next/link";
import type { Route } from "next";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
import type { ChildCard as Card } from "@/lib/server/family/view";
import { WeekBlock } from "./week-block";

/** One child's week. The words are the card: no figures to compare one child with another. */
export function ChildCard({ card }: { card: Card }) {
  const id = `child-${card.id}`;
  return (
    <article className="fam-child" aria-labelledby={id}>
      <header>
        <h2 id={id}>{card.name}</h2>
        <p>{card.place}</p>
      </header>
      {card.sharesNothing ? <p className="fam-week__line">{nothingShared(card.name)}</p> : <WeekBlock week={card.week} name={card.name} />}
      {card.consent === "due" && (
        <p className="fam-child__due">
          <Link href={`/family/${card.id}/account#agreement` as Route}>Read and agree to the privacy notice for {card.name}</Link>
        </p>
      )}
      <Link href={`/family/${card.id}` as Route} className="fam-child__go">
        {card.sharesNothing ? `About ${card.name}'s page` : `See how ${card.name} is doing`} <ArrowRight size={18} aria-hidden />
      </Link>
    </article>
  );
}

export const nothingShared = (name: string) => `You're linked. ${name} is a university student and chooses what you see, and hasn't shared anything yet.`;
