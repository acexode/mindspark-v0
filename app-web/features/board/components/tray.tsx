"use client";

import { useEffect, useRef } from "react";
import { CursorClick, HandGrabbing, HandPointing } from "@phosphor-icons/react";
import type { ConstructionTool } from "@/lib/content/construction-schema";
import type { BoardStore, Mode } from "../engine/board";
import { toolInfo, type ToolId } from "../tools/catalogue";
import { CompassArt, MarkerArt, PencilArt, PenArt, RubberArt, RulerArt, SetSquareArt, StencilArt } from "./instruments";
import { TrayOptions } from "./tray-options";
import { useBoard } from "./use-board";

interface Slot {
  id: string;
  label: string;
  /** Several tools share one instrument: the ruler draws three kinds of line. The first allowed is picked up. */
  tools: ToolId[];
  art: React.ReactNode;
  flat?: boolean;
}

const DRAW: Slot[] = [
  { id: "pick", label: "Select", tools: ["pick"], art: <CursorClick size={24} />, flat: true },
  { id: "pen", label: "Pen", tools: ["pen"], art: <PenArt /> },
  { id: "marker", label: "Highlighter", tools: ["marker"], art: <MarkerArt /> },
  { id: "rubber", label: "Rubber", tools: ["rubber"], art: <RubberArt /> },
  { id: "shapes", label: "Shapes", tools: ["line", "arrow", "rect", "ellipse"], art: <StencilArt /> },
  { id: "text", label: "Text", tools: ["text"], art: <span className="bd-tool__word">Aa</span>, flat: true },
  { id: "maths", label: "Maths", tools: ["maths"], art: <span className="bd-tool__word bd-tool__word--maths">√x</span>, flat: true },
  { id: "hand", label: "Move the paper", tools: ["hand"], art: <HandGrabbing size={24} />, flat: true },
];
const GEOMETRY: Slot[] = [
  { id: "move", label: "Move points", tools: ["move"], art: <HandPointing size={24} />, flat: true },
  { id: "point", label: "Point", tools: ["point"], art: <PencilArt /> },
  { id: "ruler", label: "Ruler", tools: ["segment", "ray", "infinite"], art: <RulerArt /> },
  { id: "compass", label: "Compasses", tools: ["compass", "circle"], art: <CompassArt /> },
  { id: "square", label: "Set square", tools: ["perp", "parallel", "mid"], art: <SetSquareArt /> },
  { id: "remove", label: "Rubber", tools: ["remove"], art: <RubberArt /> },
];

interface Props {
  board: BoardStore;
  /** A construction task's tools; null allows everything. */
  allowed: readonly ConstructionTool[] | null;
  /** A small board: fewer instruments. */
  compact?: boolean;
}

/** The tray under the paper: what is in hand stands up, and its own choices sit beside it. */
export function Tray({ board, allowed, compact }: Props) {
  const mode = useBoard(board, (s) => s.mode);
  const tool = useBoard(board, (s) => s.tool);
  const ink = useBoard(board, (s) => s.ink);
  const marker = useBoard(board, (s) => s.marker);
  const last = useRef<Record<string, ToolId>>({});
  const slots = slotsFor(mode, allowed, compact);
  const current = slots.find((s) => s.tools.includes(tool));
  useEffect(() => {
    if (current) last.current[current.id] = tool;
  }, [current, tool]);
  if (slots.length === 0) return null;

  return (
    <div className="bd-tray" data-mode={mode} data-compact={compact || undefined}>
      <div className="bd-tray__case" role="toolbar" aria-label={mode === "geometry" ? "Geometry set" : "Drawing tools"} onKeyDown={rove}>
        {slots.map((slot) => {
          const on = slot === current;
          return (
            <button
              key={slot.id}
              type="button"
              className="bd-tool"
              data-slot={slot.id}
              data-flat={slot.flat || undefined}
              data-ink={slot.id === "marker" ? marker : slot.id === "pen" || slot.id === "point" ? ink : undefined}
              aria-pressed={on}
              tabIndex={on || (!current && slot === slots[0]) ? 0 : -1}
              aria-label={slot.label}
              title={`${slot.label} (${toolInfo(slot.tools[0]!).key === " " ? "Space" : toolInfo(slot.tools[0]!).key.toUpperCase()})`}
              onClick={() => board.pick(last.current[slot.id] && slot.tools.includes(last.current[slot.id]!) ? last.current[slot.id]! : slot.tools[0]!)}
            >
              <span className="bd-tool__stand">{slot.art}</span>
            </button>
          );
        })}
      </div>
      <TrayOptions board={board} kinds={current && current.tools.length > 1 ? current.tools : []} />
    </div>
  );
}

function slotsFor(mode: Mode, allowed: readonly ConstructionTool[] | null, compact?: boolean): Slot[] {
  if (mode === "graph") return [];
  const slots = mode === "draw" ? DRAW.filter((s) => !compact || s.id !== "hand") : GEOMETRY;
  return slots.flatMap((slot) => {
    const tools = slot.tools.filter((t) => {
      const { needs } = toolInfo(t);
      return !allowed || !needs || allowed.includes(needs);
    });
    return tools.length ? [{ ...slot, tools }] : [];
  });
}

/** Arrow keys move along the tray, as in any toolbar. */
function rove(e: React.KeyboardEvent<HTMLDivElement>) {
  if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
  const buttons = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("button")];
  const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
  if (i < 0) return;
  e.preventDefault();
  e.stopPropagation();
  buttons[(i + (e.key === "ArrowRight" ? 1 : buttons.length - 1)) % buttons.length]?.focus();
}
