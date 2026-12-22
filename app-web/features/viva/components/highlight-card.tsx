"use client";

import { ArrowDown, Star } from "@phosphor-icons/react";
import type { SessionView } from "@/lib/domain/viva/view";
import { PanelMark } from "./panel-mark";
import { personOf, seatOf, type PanelPerson } from "./types";

/** The strongest or the weakest answer, with the panel's comment and how to make it better. */
export function HighlightCard({ tone, label, view, panel, turnId }: { tone: "strong" | "weak"; label: string; view: SessionView; panel: PanelPerson[]; turnId: string }) {
  const turn = view.turns.find((t) => t.id === turnId);
  const feedback = view.report?.answers.find((a) => a.turnId === turnId);
  if (!turn || !feedback) return null;
  return (
    <section className="viva-highlight" data-tone={tone} aria-label={label}>
      <p className="viva-highlight__label">
        {tone === "strong" ? <Star size={14} weight="fill" aria-hidden /> : <ArrowDown size={14} weight="bold" aria-hidden />} {label}
      </p>
      <p className="viva-highlight__q">
        <PanelMark id={turn.personaId} seat={seatOf(panel, turn.personaId)} size="sm" />
        <span>
          <span className="text-xs text-muted">
            {turn.kind === "follow-up" ? "Follow-up" : `Q${turn.number}`} · {personOf(panel, turn.personaId).name}
          </span>
          {turn.question}
        </span>
      </p>
      <p className="viva-highlight__comment">{feedback.comment}</p>
      {tone === "weak" && <p className="viva-highlight__better">{feedback.better}</p>}
    </section>
  );
}
