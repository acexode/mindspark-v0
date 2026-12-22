"use client";

import type { TurnView } from "@/lib/domain/viva/view";
import { Cite } from "./cite";
import { PanelMark } from "./panel-mark";
import { personOf, seatOf, type PanelPerson } from "./types";

/** What has been asked and answered so far, folded away so the current question has the student's attention. */
export function Transcript({ turns, panel }: { turns: TurnView[]; panel: PanelPerson[] }) {
  if (turns.length === 0) return null;
  return (
    <details className="viva-transcript">
      <summary>
        Earlier in this session <span className="text-muted">· {turns.length} question{turns.length === 1 ? "" : "s"}</span>
      </summary>
      <ol className="viva-transcript__list">
        {turns.map((turn) => (
          <li key={turn.id} className="viva-exchange">
            <PanelMark id={turn.personaId} seat={seatOf(panel, turn.personaId)} size="sm" />
            <div className="viva-exchange__body">
              <p className="viva-exchange__who">
                {turn.kind === "follow-up" ? "Follow-up" : `Q${turn.number}`} · {personOf(panel, turn.personaId).name}
              </p>
              <p className="viva-exchange__q">{turn.question}</p>
              <Cite cite={turn.cite} compact />
              {turn.passed ? <p className="viva-exchange__passed">You passed on this one.</p> : <p className="viva-exchange__a">{turn.answer}</p>}
            </div>
          </li>
        ))}
      </ol>
    </details>
  );
}
