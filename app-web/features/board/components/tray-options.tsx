"use client";

import { inkItems } from "@/lib/domain/board/edit";
import { INK_NAMES } from "@/lib/domain/board/describe";
import { radiusOf } from "@/lib/domain/board/geometry/evaluate";
import { HIGHLIGHTS, INKS } from "@/lib/domain/board/types";
import type { BoardStore } from "../engine/board";
import { toolInfo, type ToolId } from "../tools/catalogue";
import { KindMark } from "./instruments";
import { useBoard } from "./use-board";

const INKED: readonly ToolId[] = ["pen", "line", "arrow", "rect", "ellipse", "text", "maths", "pick"];
const WEIGHED: readonly ToolId[] = ["pen", "marker", "rubber", "line", "arrow", "rect", "ellipse", "text", "maths"];
const WEIGHTS = ["Fine", "Medium", "Broad"] as const;

/** The choices that belong to what is in hand: ink and width, the kind of line, or how far the compasses are open. */
export function TrayOptions({ board, kinds }: { board: BoardStore; kinds: readonly ToolId[] }) {
  const tool = useBoard(board, (s) => s.tool);
  const ink = useBoard(board, (s) => s.ink);
  const marker = useBoard(board, (s) => s.marker);
  const weight = useBoard(board, (s) => s.weight);
  const picked = useBoard(board, (s) => s.picked);
  const inks = tool === "marker" ? HIGHLIGHTS : INKED.includes(tool) && (tool !== "pick" || picked.size > 0) ? INKS : [];
  const weights = WEIGHED.includes(tool);
  if (!kinds.length && !inks.length && !weights && tool !== "compass") return null;

  return (
    <div className="bd-options">
      {kinds.length > 0 && (
        <div className="bd-options__group" role="group" aria-label="Kind">
          {kinds.map((k) => (
            <button key={k} type="button" className="bd-kind" aria-pressed={tool === k} aria-label={toolInfo(k).label} title={`${toolInfo(k).label} (${toolInfo(k).key.toUpperCase()})`} onClick={() => board.pick(k)}>
              <KindMark kind={k} />
            </button>
          ))}
        </div>
      )}
      {tool === "compass" && <Opening board={board} />}
      {inks.length > 0 && (
        <div className="bd-options__group" role="group" aria-label="Colour">
          {inks.map((name) => (
            <button
              key={name}
              type="button"
              className="bd-inkpot"
              data-ink={name}
              aria-pressed={name === (tool === "marker" ? marker : ink)}
              aria-label={INK_NAMES[name]}
              title={INK_NAMES[name]}
              onClick={() => {
                if (tool === "marker") return board.set({ marker: name as (typeof HIGHLIGHTS)[number] });
                const next = name as (typeof INKS)[number];
                const { doc } = board.state;
                if (tool === "pick") board.commit({ ...doc, items: inkItems(doc.items, picked, next) }, `Made ${INK_NAMES[next]}.`);
                board.set({ ink: next });
              }}
            />
          ))}
        </div>
      )}
      {weights && (
        <div className="bd-options__group" role="group" aria-label="Width">
          {WEIGHTS.map((label, i) => (
            <button key={label} type="button" className="bd-weight" data-weight={i} aria-pressed={weight === i} aria-label={label} title={label} onClick={() => board.set({ weight: i as 0 | 1 | 2 })}>
              <span />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** The compasses' width as a number, for a construction that gives one ("open them to 6 cm"). */
function Opening({ board }: { board: BoardStore }) {
  const opening = useBoard(board, (s) => s.opening);
  const cm = Math.round((radiusOf(opening, board.shapes) ?? 4) * 10) / 10;
  const set = (n: number) => Number.isFinite(n) && n > 0 && board.set({ opening: { len: Math.min(60, Math.round(n * 10) / 10) } });
  return (
    <div className="bd-options__group bd-opening">
      <button type="button" aria-label="Close the compasses a little" onClick={() => set(cm - 0.5)}>
        −
      </button>
      <label>
        <span className="sr-only">Compass width in cm</span>
        <input key={cm} type="text" inputMode="decimal" defaultValue={cm} onBlur={(e) => set(Number(e.target.value))} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
        <span aria-hidden>cm</span>
      </label>
      <button type="button" aria-label="Open the compasses a little" onClick={() => set(cm + 0.5)}>
        +
      </button>
    </div>
  );
}
