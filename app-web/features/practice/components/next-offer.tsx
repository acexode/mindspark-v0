"use client";

import Link from "next/link";
import type { Route } from "next";
import { useEffect, useState } from "react";
import { ArrowRight, MapTrifold, Sword } from "@phosphor-icons/react";
import { offerAfterPractice } from "@/features/practice/server/offer-actions";
import type { PracticeOffer } from "@/lib/server/practice/offer";

/** After a good session on a topic: one way to use it. Asked for once the session is over, so it reads the marks just made. */
export function NextOffer({ topicId }: { topicId: string }) {
  const [offer, setOffer] = useState<PracticeOffer | null>(null);
  useEffect(() => {
    let live = true;
    void offerAfterPractice(topicId).then((found) => {
      // Asked twice (a page refreshed underneath), the first answer stands: a challenge is only offered once.
      if (live) setOffer((was) => was ?? found);
    });
    return () => {
      live = false;
    };
  }, [topicId]);

  if (!offer) return null;
  const Icon = offer.kind === "arena" ? Sword : MapTrifold;
  return (
    <Link className="next-offer" href={offer.href as Route}>
      <Icon size={22} weight="duotone" aria-hidden />
      <span>
        <strong>{offer.title}</strong>
        <small>{offer.line}</small>
      </span>
      <ArrowRight size={16} weight="bold" aria-hidden />
    </Link>
  );
}
