"use client";

import { ArrowsIn, Minus, Plus } from "@phosphor-icons/react";
import { boxOfDoc } from "@/lib/domain/board/miniature";
import { fitAbove } from "@/lib/domain/board/view";
import { covered, type BoardStore } from "../engine/board";
import { useBoard } from "./use-board";

export function ZoomDial({ board }: { board: BoardStore }) {
  const scale = useBoard(board, (s) => s.view.scale);
  return (
    <div className="bd-zoom" role="group" aria-label="Zoom">
      <button type="button" aria-label="Zoom in" title="Zoom in (+)" onClick={() => board.zoom(1.25)}>
        <Plus size={17} aria-hidden />
      </button>
      <button type="button" aria-label="Zoom out" title="Zoom out (-)" onClick={() => board.zoom(0.8)}>
        <Minus size={17} aria-hidden />
      </button>
      <button type="button" aria-label={`Fit the drawing. Now at ${Math.round((scale / 40) * 100)}%`} title="Fit the drawing" onClick={() => board.set({ view: fitAbove(boxOfDoc(board.state.doc, board.state.readings), board.state.size, covered(board.state.size)) })}>
        <ArrowsIn size={17} aria-hidden />
      </button>
    </div>
  );
}
