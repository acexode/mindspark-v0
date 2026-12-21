"use client";

import Link from "next/link";
import type { Route } from "next";
import { useEffect, useRef } from "react";
import { ArrowRight, Compass, X } from "@phosphor-icons/react";
import { MasteryBar, masteryLabel } from "@/components/ui/mastery-badge";
import type { MapNodeData } from "@/lib/server/knowledge-graph/subject-map";

/** The chosen subtopic: mastery, when it was last practised, what it builds on, and where to go next. */
export function NodePanel({ node, courseOrder, onClose }: { node: MapNodeData | null; courseOrder: boolean; onClose: () => void }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!node) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [node, onClose]);

  if (!node) {
    return (
      <aside className="kg-panel is-empty" aria-live="polite">
        <Compass size={28} weight="duotone" aria-hidden />
        <p className="kg-panel__lead">Choose a subtopic on the map to see how you are doing and where it leads.</p>
        <p className="kg-panel__hint">Drag to move around. Pinch, or use the buttons, to zoom.</p>
      </aside>
    );
  }

  const started = node.evidenceCount > 0;
  const needsWord = courseOrder ? "Comes after" : "Builds on";
  return (
    <aside ref={ref} className="kg-panel" aria-live="polite" aria-label={`${node.name} details`}>
      <div className="kg-panel__head">
        <div>
          <p className="card-kicker">{node.role === "own" ? node.topicName : `${node.subjectName} · ${node.topicName}`}</p>
          <h3>{node.name}</h3>
        </div>
        <button type="button" className="kg-panel__close" onClick={onClose} aria-label="Close details">
          <X size={18} aria-hidden />
        </button>
      </div>

      <div className="kg-panel__mastery">
        <span className={`kg-panel__score is-${node.state.replace("_", "-")}`}>{started ? `${node.score}%` : "—"}</span>
        <div>
          <strong>{started ? masteryLabel(node.state) : "Not started"}</strong>
          <MasteryBar score={node.score} label={`${node.name} mastery`} />
          <small>
            {node.lastPractised}
            {started ? ` · ${node.evidenceCount} answer${node.evidenceCount === 1 ? "" : "s"}` : ""}
          </small>
        </div>
      </div>

      {node.laterLabel && <p className="kg-panel__note">{node.laterLabel}. Nothing to do here yet; it comes up in a later class.</p>}
      {node.locked && <p className="kg-panel__note">{node.locked}</p>}

      {node.needs.length > 0 && (
        <div className="kg-panel__rel">
          <h4>{needsWord}</h4>
          <p>{node.needs.join(", ")}</p>
        </div>
      )}
      {node.leadsTo.length > 0 && (
        <div className="kg-panel__rel">
          <h4>{courseOrder ? "Comes before" : "Leads on to"}</h4>
          <p>{node.leadsTo.join(", ")}</p>
        </div>
      )}

      <div className="kg-panel__actions">
        {node.learnHref && (
          <Link className="primary-action" href={node.learnHref as Route}>
            {started ? "Review lesson" : "Learn"}
          </Link>
        )}
        {node.practiceHref && (
          <Link className={node.learnHref ? "secondary-action" : "primary-action"} href={node.practiceHref as Route}>
            Practise
          </Link>
        )}
        {!node.learnHref && !node.practiceHref && !node.laterLabel && !node.locked && (
          <p className="kg-panel__hint">No lesson or questions here yet.</p>
        )}
      </div>
      {node.stuckHref && (
        <Link className="kg-panel__link" href={node.stuckHref as Route}>
          Why am I stuck? <ArrowRight size={14} weight="bold" aria-hidden />
        </Link>
      )}
      {node.mapHref && (
        <Link className="kg-panel__link" href={node.mapHref as Route}>
          Open {node.topicName} on the map <ArrowRight size={14} weight="bold" aria-hidden />
        </Link>
      )}
    </aside>
  );
}
