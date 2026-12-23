"use client";

import Link from "next/link";
import type { Route } from "next";
import { useEffect, useRef } from "react";
import { ArrowRight, Compass, X } from "@phosphor-icons/react";
import { MasteryBar, masteryLabel } from "@/components/ui/mastery-badge";
import type { MapNodeData } from "@/lib/server/knowledge-graph/subject-map";

/**
 * The chosen subtopic: mastery, when it was last practised, what it builds on, and where to go next. On a wide
 * screen it lies over the map's right side, so the map keeps the full width while nothing is chosen; below
 * 1025px it sits under the map. With nothing chosen it is one line of help.
 */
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
      <p className="kg-panel-hint" aria-live="polite">
        <Compass size={18} weight="duotone" aria-hidden />
        <span>
          Choose a subtopic to see how you are doing and where it leads. <span className="kg-panel-hint__how">Drag to move around; pinch or use the buttons to zoom.</span>
        </span>
      </p>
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

      <div className="kg-panel__mastery" data-placed={node.placedPast || undefined}>
        {!node.placedPast && <span className={`kg-panel__score is-${node.state.replace("_", "-")}`}>{started ? `${node.score}%` : "—"}</span>}
        <div>
          <strong>{started ? masteryLabel(node.state) : node.placedPast ? "Placed past" : "Not started"}</strong>
          {node.placedPast ? (
            <small>Before your starting point, from the questions you answered. It is open whenever you want it, and has no mastery until you practise it.</small>
          ) : (
            <>
              <MasteryBar score={node.score} label={`${node.name} mastery`} />
              <small>
                {node.lastPractised}
                {started ? ` · ${node.evidenceCount} answer${node.evidenceCount === 1 ? "" : "s"}` : ""}
              </small>
            </>
          )}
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
