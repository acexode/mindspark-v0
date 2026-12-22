"use client";

import Link from "next/link";
import type { Route } from "next";
import { useEffect, useState } from "react";
import { ArrowRight, MagnifyingGlass } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import { pendingPatternCard, snoozePattern, type PatternCard } from "@/features/mistakes/server/pattern-actions";
import { checkHref } from "./labels";

/**
 * The end-of-session card (plan 3.2): shown only on a finished session's summary, never mid-question, when a
 * misconception has become suspected. Asks for nothing until the student chooses to check.
 */
export function PatternCheckCard() {
  const [card, setCard] = useState<PatternCard | null>(null);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    let live = true;
    void pendingPatternCard().then((found) => {
      if (live) setCard(found);
    });
    return () => {
      live = false;
    };
  }, []);

  if (!card || hidden) return null;
  const { pattern } = card;
  return (
    <aside className="pt-card" aria-labelledby="pt-card-title">
      <span className="pt-card__mark" aria-hidden>
        <MagnifyingGlass size={20} weight="duotone" />
      </span>
      <div className="pt-card__body">
        <p className="pt-card__eyebrow">{pattern.subjectName ? `${pattern.subjectName} · before you go` : "Before you go"}</p>
        <h2 id="pt-card-title">We may have spotted a pattern</h2>
        <p className="pt-card__wording">
          <MathText text={pattern.wording} />
        </p>
        <p className="pt-card__note">
          {card.resume ? "You started a quick check on this. Finish it to know for sure." : "Three quick questions will tell us."}{" "}
          <span className="num">({card.minutes} minutes)</span>
        </p>
        <div className="pt-card__actions">
          <Link className="btn btn--primary" href={checkHref(pattern.id) as Route}>
            {card.resume ? "Finish the check" : "Check now"} <ArrowRight size={18} weight="bold" aria-hidden />
          </Link>
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => {
              setHidden(true);
              void snoozePattern(pattern.id);
            }}
          >
            Not now
          </button>
        </div>
      </div>
    </aside>
  );
}
