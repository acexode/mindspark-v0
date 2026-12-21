"use client";

import { useEffect, useRef, useState } from "react";
import { Sparkle } from "@phosphor-icons/react";
import type { StoredCoachSummary } from "@/lib/domain/exam-analytics/summary";
import type { SummaryResult } from "@/features/exam-coach/server/summary-actions";

interface Props {
  id: string;
  /** The stored paragraph, if one was written by the current prompt. */
  initial: StoredCoachSummary | null;
  /** An online model is configured. Without one the card never appears and nothing is requested. */
  available: boolean;
  request: (id: string) => Promise<SummaryResult>;
}

/**
 * The optional AI-written paragraph above the findings. Asked for once per paper, then stored; if no model can
 * write one, the card simply does not appear and the coach's own headline stands.
 */
export function CoachSummary({ id, initial, available, request }: Props) {
  const [summary, setSummary] = useState<StoredCoachSummary | null>(initial);
  const [state, setState] = useState<"idle" | "loading" | "none">(initial ? "idle" : available ? "loading" : "none");
  const asked = useRef(false);

  useEffect(() => {
    if (initial || !available || asked.current) return;
    asked.current = true;
    request(id)
      .then((r) => {
        if (r.ok) {
          setSummary(r.summary);
          setState("idle");
        } else setState("none");
      })
      .catch(() => setState("none"));
  }, [available, id, initial, request]);

  if (state === "none" && !summary) return null;
  return (
    <section className="card coach-ai" aria-labelledby="coach-ai-title" aria-busy={state === "loading"}>
      <span className="coach-ai__kicker" id="coach-ai-title">
        <Sparkle size={16} weight="fill" aria-hidden="true" /> In a few words
        <span className="coach-ai__label">Written by AI from the findings below</span>
      </span>
      {summary ? (
        <p className="coach-ai__text">{summary.text}</p>
      ) : (
        <div className="coach-ai__wait" role="status">
          <span className="coach-ai__line" />
          <span className="coach-ai__line" />
          <span className="coach-ai__line coach-ai__line--short" />
          <span className="sr-only">Writing a short summary of your findings…</span>
        </div>
      )}
    </section>
  );
}
