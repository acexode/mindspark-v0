import Link from "next/link";
import type { Route } from "next";
import { ArrowRight, Signpost } from "@phosphor-icons/react/dist/ssr";
import type { PlacementOfferView } from "@/lib/server/placement/service";
import { startFromBeginning } from "../server/actions";

/** Offered to a new JSS2 or JSS3 student: a few questions, or the beginning. Either choice takes the card away. */
export function PlacementOffer({ offers }: { offers: PlacementOfferView[] }) {
  if (offers.length === 0) return null;
  const only = offers.length === 1 ? offers[0]! : null;

  return (
    <section className="pl-offer" aria-labelledby="pl-offer-title" style={{ ["--accent" as string]: offers[0]!.accent }}>
      <span className="pl-offer__icon" aria-hidden>
        <Signpost size={26} weight="duotone" />
      </span>
      <div className="pl-offer__words">
        <h2 id="pl-offer-title">{only ? `Where should you start in ${only.name}?` : "Where should you start?"}</h2>
        <p>
          You may know some of this already. Answer a few questions and we will find the right lesson to begin with. No marks, and no clock.
        </p>
      </div>
      <ul className="pl-offer__subjects">
        {offers.map((offer) => (
          <li key={offer.subjectId}>
            {!only && <strong>{offer.name}</strong>}
            <Link className="primary-action" href={`/placement/${offer.slug}` as Route} aria-label={`${goLabel(offer)}, ${offer.name}`}>
              {goLabel(offer)} <ArrowRight size={16} weight="bold" aria-hidden />
            </Link>
            <form action={startFromBeginning.bind(null, offer.subjectId)}>
              <button type="submit" className="pl-quiet" aria-label={`Start ${offer.name} from the beginning`}>
                Start from the beginning
              </button>
            </form>
          </li>
        ))}
      </ul>
    </section>
  );
}

function goLabel(offer: PlacementOfferView): string {
  if (offer.kind === "offer") return "Find my place";
  return offer.answered > 0 ? `Carry on from question ${offer.answered + 1}` : "Carry on";
}
