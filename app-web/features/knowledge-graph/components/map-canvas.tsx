"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowsIn, Minus, Plus } from "@phosphor-icons/react";
import { NODE_H, NODE_W } from "@/lib/domain/knowledge-graph/layout";
import type { SubjectMapData } from "@/lib/server/knowledge-graph/subject-map";
import { MapNodeButton } from "./map-node";
import { usePanZoom } from "./use-pan-zoom";

interface MapCanvasProps {
  data: SubjectMapData;
  chosen: string | null;
  onChoose: (id: string | null) => void;
}

/** Width of the details panel laid over the map on a wide screen, with its gap (see .kg-panel in knowledge-graph.css). */
const PANEL_COVER = 352;
const PANEL_OVER_MAP = "(min-width: 1025px)";
const covered = (open: boolean) => (open && window.matchMedia(PANEL_OVER_MAP).matches ? PANEL_COVER : 0);

/** The map itself: lanes, arrows and nodes in one SVG, panned and zoomed in the browser. */
export function MapCanvas({ data, chosen, onChoose }: MapCanvasProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageHeight, setStageHeight] = useState(Math.min(Math.max(data.height, 280), 600));
  const focus = useMemo(() => {
    if (data.mode !== "cluster") return undefined;
    const lane = data.lanes.find((l) => l.id === data.focusTopicId);
    const own = data.nodes.filter((n) => n.role === "own");
    if (!lane || own.length === 0) return undefined;
    const left = Math.min(...own.map((n) => n.x));
    const right = Math.max(...own.map((n) => n.x + NODE_W));
    return { x: left - 12, y: lane.y, w: right - left + 24, h: lane.height };
  }, [data]);
  const pz = usePanZoom(stageRef, data.width, data.height, setStageHeight, focus);

  const laneIndex = useMemo(() => new Map(data.lanes.map((l, i) => [l.id, i])), [data.lanes]);
  // Tab order follows the picture: lane by lane, left to right, top to bottom.
  const ordered = useMemo(
    () =>
      [...data.nodes].sort((a, b) => {
        const la = laneIndex.get(a.role === "own" ? a.topicId : a.role) ?? 0;
        const lb = laneIndex.get(b.role === "own" ? b.topicId : b.role) ?? 0;
        return la - lb || a.x - b.x || a.y - b.y;
      }),
    [data.nodes, laneIndex],
  );
  const related = useMemo(() => {
    const set = new Set<string>();
    if (!chosen) return set;
    for (const e of data.edges) {
      if (e.from === chosen) set.add(e.to);
      if (e.to === chosen) set.add(e.from);
    }
    return set;
  }, [chosen, data.edges]);
  const own = useMemo(() => new Set(data.nodes.filter((n) => n.role === "own").map((n) => n.id)), [data.nodes]);
  const later = useMemo(() => new Set(data.nodes.filter((n) => n.laterInSchool).map((n) => n.id)), [data.nodes]);

  useEffect(() => {
    if (!chosen) return;
    const node = data.nodes.find((n) => n.id === chosen);
    if (node) pz.reveal(node.x, node.y, NODE_W, NODE_H, covered(true));
    // Only when the choice changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosen]);

  const { x, y, k } = pz.view;
  return (
    <div
      ref={stageRef}
      className="kg-stage"
      style={{ height: stageHeight }}
      tabIndex={0}
      role="group"
      aria-label="Subject map. Tab to a subtopic and press Enter to open it. Arrow keys move the map; plus and minus zoom."
      onKeyDown={pz.onKeyDown}
      {...pz.pointerHandlers}
    >
      <svg className="kg-svg" width="100%" height="100%">
        <defs>
          <marker id="kg-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 1 L9 5 L0 9 z" className="kg-arrowhead" />
          </marker>
          <marker id="kg-arrow-outer" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 1 L9 5 L0 9 z" className="kg-arrowhead is-outer" />
          </marker>
          <marker id="kg-arrow-hi" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 1 L9 5 L0 9 z" className="kg-arrowhead is-hi" />
          </marker>
        </defs>
        <g transform={`translate(${x} ${y}) scale(${k})`}>
          {data.lanes.map((lane) => (
            <g key={lane.id} className={`kg-lane ${lane.id === "builds-on" || lane.id === "leads-to" ? "is-outer" : ""}`}>
              <rect x={6} y={lane.y} width={data.width - 12} height={lane.height} rx={14} />
              <text x={22} y={lane.y + 22}>
                {lane.label}
              </text>
            </g>
          ))}
          {data.edges.map((e) => {
            const hi = chosen !== null && (e.from === chosen || e.to === chosen);
            const outer = !(own.has(e.from) && own.has(e.to));
            const cls = [
              "kg-edge",
              e.kind === "course-order" ? "is-inferred" : "",
              later.has(e.from) ? "is-later" : "",
              // An arrow to or from another topic stays in the background until one of its ends is chosen.
              outer ? "is-outer" : "",
              hi ? "is-hi" : chosen ? "is-dim" : "",
            ].join(" ");
            return <path key={`${e.from}>${e.to}`} d={e.d} className={cls} markerEnd={`url(#${hi ? "kg-arrow-hi" : outer ? "kg-arrow-outer" : "kg-arrow"})`} />;
          })}
          {ordered.map((node) => (
            <foreignObject key={node.id} x={node.x} y={node.y} width={NODE_W} height={NODE_H} className="kg-fo">
              <MapNodeButton
                node={node}
                chosen={chosen === node.id}
                dimmed={chosen !== null && chosen !== node.id && !related.has(node.id)}
                onChoose={() => onChoose(chosen === node.id ? null : node.id)}
                onFocus={() => pz.reveal(node.x, node.y, NODE_W, NODE_H, covered(chosen !== null))}
              />
            </foreignObject>
          ))}
        </g>
      </svg>
      <div className="kg-zoom" onPointerDown={(e) => e.stopPropagation()}>
        <button type="button" onClick={() => pz.zoomBy(1.25)} aria-label="Zoom in">
          <Plus size={16} weight="bold" aria-hidden />
        </button>
        <button type="button" onClick={() => pz.zoomBy(0.8)} aria-label="Zoom out">
          <Minus size={16} weight="bold" aria-hidden />
        </button>
        <button type="button" onClick={pz.fit} aria-label="Fit the map">
          <ArrowsIn size={16} weight="bold" aria-hidden />
        </button>
      </div>
    </div>
  );
}
