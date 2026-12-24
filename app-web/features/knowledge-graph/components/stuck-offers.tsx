"use client";

import Link from "next/link";
import type { Route } from "next";
import { useEffect, useState } from "react";
import { ArrowRight, Lifebuoy } from "@phosphor-icons/react";
import { stuckAfterSession } from "@/features/knowledge-graph/server/stuck-actions";
import type { StuckOffer } from "@/lib/server/knowledge-graph/service";

/**
 * On a finished session's summary (practice, quiz, notebook review) and after a lesson's last check: Why am I stuck? for the subtopics it left low,
 * naming what earlier looks like the cause. Asked for once the session is over, so it reads the marks just made.
 */
export function StuckOffers({ subtopicIds }: { subtopicIds: readonly string[] }) {
  const [offers, setOffers] = useState<StuckOffer[]>([]);
  const key = [...new Set(subtopicIds)].sort().join(",");

  useEffect(() => {
    if (!key) return;
    let live = true;
    void stuckAfterSession(key.split(",")).then((found) => {
      if (live) setOffers(found);
    });
    return () => {
      live = false;
    };
  }, [key]);

  if (offers.length === 0) return null;
  return (
    <aside className="stuck-offers" aria-labelledby="stuck-offers-title">
      <span className="stuck-offers__mark" aria-hidden>
        <Lifebuoy size={20} weight="duotone" />
      </span>
      <div className="stuck-offers__body">
        <h2 id="stuck-offers-title">Still finding {offers.length === 1 ? "this" : "these"} hard? Something earlier may be in the way.</h2>
        <ul>
          {offers.map((offer) => (
            <li key={offer.subtopicId}>
              <Link href={offer.href as Route}>
                <span className="stuck-offers__name">Why am I stuck on {offer.name}?</span>
                <span className="stuck-offers__cause">
                  Start with {offer.causeName}
                  {offer.causePlacedPast ? ", which your placement check skipped" : offer.causeScore === null ? ", which you have not opened yet" : ` (${offer.causeScore}%)`}
                </span>
                <ArrowRight className="stuck-offers__go" size={16} weight="bold" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
