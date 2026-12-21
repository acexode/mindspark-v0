"use client";

import Link from "next/link";
import type { Route } from "next";
import { useEffect, useState } from "react";
import { ArrowRight, ClockCounterClockwise } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import { QuestionCard } from "@/features/practice/components/question-card";
import type { PublicQuestion } from "@/lib/content/schema";
import type { WelcomeBack } from "@/lib/domain/learning-memory/welcome";

interface Card {
  welcome: WelcomeBack;
  /** A reviewed bank question from last session's subtopic, in its public shape. Graded by the practice action. */
  question: PublicQuestion | null;
  lessonHref: string | null;
  accent?: string;
}

/**
 * Home, after three or more days away: where the student left off, what tripped them up, and one quick question
 * from that subtopic. "Not now" hides it for this visit.
 *
 * Always rendered, with `card` null when there is nothing to say. Answering the question makes today the last
 * session, so the server's next render sends null; the card keeps what it was first given, so the student still
 * sees their feedback. It is gone on the next visit.
 */
export function WelcomeBackSlot({ card }: { card: Card | null }) {
  const [kept] = useState(card);
  return kept ? <WelcomeBackCard {...kept} /> : null;
}

function WelcomeBackCard({ welcome, question, lessonHref, accent }: Card) {
  const storageKey = `mindspark-welcome-${welcome.subtopicId}-${welcome.on}`;
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    if (sessionStorage.getItem(storageKey)) setHidden(true);
  }, [storageKey]);

  if (hidden) return null;

  function dismiss() {
    sessionStorage.setItem(storageKey, "1");
    setHidden(true);
  }

  return (
    <section className="wb" aria-labelledby="wb-title" style={accent ? { ["--accent" as string]: accent } : undefined} data-has-question={question ? "" : undefined}>
      <div className="wb__intro">
        <p className="wb__eyebrow">
          <ClockCounterClockwise size={16} weight="bold" aria-hidden /> Welcome back
        </p>
        <h2 id="wb-title">
          Last time, {welcome.ago}, you worked on <span className="wb__topic">{welcome.subtopicName}</span>.
        </h2>
        {welcome.tricky && (
          <p className="wb__tricky">
            <MathText text={welcome.tricky} />
          </p>
        )}
        <p className="wb__lead">{question ? "Try one quick question to warm up before you move on." : "A quick look back at the lesson will warm you up before you move on."}</p>
        <div className="wb__actions">
          {lessonHref && (
            <Link className="btn btn--secondary btn--sm" href={lessonHref as Route}>
              Revisit the lesson <ArrowRight size={14} weight="bold" aria-hidden />
            </Link>
          )}
          <button type="button" className="btn btn--ghost btn--sm" onClick={dismiss}>
            Not now
          </button>
        </div>
        <p className="wb__why">
          From <Link href="/profile/memory">what Mindspark remembers</Link> about your study.
        </p>
      </div>
      {question && (
        <div className="wb__question">
          <p className="wb__qlabel">One quick question</p>
          <QuestionCard question={question} compact surface="practice" />
        </div>
      )}
    </section>
  );
}
