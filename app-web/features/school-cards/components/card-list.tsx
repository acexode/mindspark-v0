import Link from "next/link";
import type { Route } from "next";
import { CaretRight } from "@phosphor-icons/react/dist/ssr";
import type { MyCard } from "@/lib/domain/school-cards/types";
import { average, ordinal, termTitle } from "@/lib/domain/school-cards/words";

/** Published report sheets, newest first. `at` is where each one opens. */
export function CardList({ cards, at }: { cards: MyCard[]; at: string }) {
  return (
    <ul className="rc-list">
      {cards.map(({ sheetId, card, broughtIn }) => (
        <li key={sheetId}>
          <Link href={`${at}/${sheetId}` as Route}>
            <span className="rc-list__what">
              <b>{termTitle(card)}</b>
              <span>
                {card.className}, {card.school.name}
                {broughtIn && ". From a file you brought in"}
              </span>
            </span>
            <span className="rc-list__how">
              <b>{average(card.average)}</b>
              <span>average{card.position !== undefined && card.classSize > 1 && `, ${ordinal(card.position)} of ${card.classSize}`}</span>
            </span>
            <CaretRight size={16} weight="bold" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}
