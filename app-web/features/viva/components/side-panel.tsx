"use client";

import { useState } from "react";
import { CheckCircle } from "@phosphor-icons/react";
import type { PersonaId } from "@/lib/domain/viva/types";
import type { SessionView } from "@/lib/domain/viva/view";
import { PanelMark } from "./panel-mark";
import type { PanelPerson } from "./types";

interface Props {
  view: SessionView;
  panel: PanelPerson[];
  speaking: PersonaId | null;
  ending: boolean;
  onEnd: () => void;
}

/** Beside the question: the panel (who is speaking), how far along the session is, and the parts of the source asked about. */
export function SidePanel({ view, panel, speaking, ending, onEnd }: Props) {
  const [confirm, setConfirm] = useState(false);
  const { mainAsked, mainTotal, followUps } = view.progress;
  const share = mainTotal > 0 ? Math.min(1, mainAsked / mainTotal) : 0;
  const sections = view.sections.filter((s) => s.askable);

  return (
    <aside className="viva-side" aria-label="The panel and your progress">
      <div className="viva-side__card">
        <p className="viva-side__label">
          Question {mainAsked} of {mainTotal}
          {followUps > 0 ? ` · ${followUps} follow-up${followUps === 1 ? "" : "s"}` : ""}
        </p>
        <span className="viva-progress" aria-hidden>
          <span style={{ transform: `scaleX(${share})` }} />
        </span>
        <ul className="viva-side__panel">
          {panel.map((p, seat) => (
            <li key={p.id} className={speaking === p.id ? "is-speaking" : undefined} aria-current={speaking === p.id ? "true" : undefined}>
              <PanelMark id={p.id} seat={seat} size="sm" speaking={speaking === p.id} />
              <span>
                <strong>{p.name}</strong>
                <small>{speaking === p.id ? "Asking now" : p.role}</small>
              </span>
            </li>
          ))}
        </ul>
      </div>

      {sections.length > 1 && (
        <div className="viva-side__card viva-side__outline">
          <p className="viva-side__label">Your source</p>
          <ul>
            {sections.map((s) => (
              <li key={s.id} className={s.cited ? "is-cited" : undefined}>
                {s.cited ? <CheckCircle size={14} weight="fill" aria-label="Asked about" /> : <span className="viva-dot" aria-hidden />}
                <span>{s.title}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="viva-side__end">
        {confirm ? (
          <span role="group" aria-label="End the session now?">
            <span className="text-xs text-secondary">End now? You get feedback on what you answered.</span>
            <span className="viva-side__end-actions">
              <button type="button" className="btn btn--secondary btn--sm" onClick={onEnd} disabled={ending}>
                End session
              </button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setConfirm(false)} autoFocus>
                Carry on
              </button>
            </span>
          </span>
        ) : (
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setConfirm(true)}>
            End the session early
          </button>
        )}
      </div>
    </aside>
  );
}
