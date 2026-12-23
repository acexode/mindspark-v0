"use client";

import { masteryLabel } from "@/components/ui/mastery-badge";
import type { MapNodeData } from "@/lib/server/knowledge-graph/subject-map";

const RING = 2 * Math.PI * 8;

/** One subtopic on the map: a ring for its mastery, its name, and one quiet line of detail. */
export function MapNodeButton({
  node,
  chosen,
  dimmed,
  onChoose,
  onFocus,
}: {
  node: MapNodeData;
  chosen: boolean;
  dimmed: boolean;
  onChoose: () => void;
  onFocus: () => void;
}) {
  const started = node.evidenceCount > 0;
  const meta = node.laterLabel
    ? node.laterLabel
    : node.role !== "own"
      ? node.subjectName === node.topicName
        ? node.subjectName
        : `${node.subjectName} · ${node.topicName}`
      : started
        ? `${node.score}% · ${masteryLabel(node.state)}`
        : node.placedPast
          ? "Placed past"
          : "Not started";
  const label = [
    node.name,
    started ? `${node.score}%, ${masteryLabel(node.state).toLowerCase()}` : node.placedPast ? "placed past" : "not started",
    node.role !== "own" ? `from ${node.subjectName}, ${node.topicName}` : "",
    node.laterLabel ?? "",
    node.locked ? "topic not open yet" : "",
  ]
    .filter(Boolean)
    .join(", ");

  const cls = [
    "kg-node",
    `is-${node.placedPast ? "placed" : node.state.replace("_", "-")}`,
    `role-${node.role}`,
    node.laterInSchool ? "is-later" : "",
    node.locked ? "is-locked" : "",
    node.stuck ? "is-stuck" : "",
    chosen ? "is-chosen" : "",
    dimmed ? "is-dimmed" : "",
  ].join(" ");

  return (
    <button type="button" className={cls} aria-pressed={chosen} aria-label={label} onClick={onChoose} onFocus={onFocus}>
      <svg className="kg-ring" viewBox="0 0 20 20" aria-hidden>
        <circle cx="10" cy="10" r="8" className="kg-ring__track" />
        {started && (
          <circle
            cx="10"
            cy="10"
            r="8"
            className="kg-ring__fill"
            strokeDasharray={`${(Math.max(4, node.score) / 100) * RING} ${RING}`}
            transform="rotate(-90 10 10)"
          />
        )}
      </svg>
      <span className="kg-node__text">
        <span className="kg-node__name">{node.name}</span>
        <span className="kg-node__meta">{meta}</span>
      </span>
    </button>
  );
}
