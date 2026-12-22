"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUUpLeft, ArrowUUpRight, DownloadSimple } from "@phosphor-icons/react";
import { PAPER_NAMES } from "@/lib/domain/board/describe";
import { isEmptyDoc, PAPERS } from "@/lib/domain/board/types";
import type { BoardStore } from "../engine/board";
import { downloadPicture } from "../engine/export-png";
import { useBoard } from "./use-board";

/** Undo, the paper, and taking a picture away. */
export function SheetActions({ board, title, children, fixedPaper }: { board: BoardStore; title: string; children?: React.ReactNode; fixedPaper?: boolean }) {
  const canUndo = useBoard(board, (s) => s.canUndo);
  const canRedo = useBoard(board, (s) => s.canRedo);
  const doc = useBoard(board, (s) => s.doc);
  return (
    <div className="bd-actions">
      <button type="button" className="bd-act" aria-label="Undo" title="Undo (Ctrl Z)" disabled={!canUndo} onClick={() => board.undo()}>
        <ArrowUUpLeft size={20} aria-hidden />
      </button>
      <button type="button" className="bd-act" aria-label="Redo" title="Redo (Ctrl Y)" disabled={!canRedo} onClick={() => board.redo()}>
        <ArrowUUpRight size={20} aria-hidden />
      </button>
      {!fixedPaper && <PaperMenu board={board} />}
      <button type="button" className="bd-act" aria-label="Save a picture" title="Save a picture (PNG)" disabled={isEmptyDoc(doc)} onClick={() => void downloadPicture(board, title).then((ok) => board.set({ said: ok ? "Picture saved." : "The picture could not be made." }))}>
        <DownloadSimple size={20} aria-hidden />
      </button>
      {children}
    </div>
  );
}

function PaperMenu({ board }: { board: BoardStore }) {
  const paper = useBoard(board, (s) => s.doc.paper);
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    const escape = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <div className="bd-paper" ref={wrap}>
      <button type="button" className="bd-act" aria-expanded={open} aria-label={`Paper: ${PAPER_NAMES[paper]}`} title="Paper" onClick={() => setOpen(!open)}>
        <span className="bd-swatch bd-swatch--sm" data-paper={paper} />
      </button>
      {open && (
        <div className="bd-paper__menu" role="group" aria-label="Choose the paper">
          {PAPERS.map((p) => (
            <button key={p} type="button" aria-pressed={p === paper} onClick={() => { board.commit({ ...board.state.doc, paper: p }, `${PAPER_NAMES[p]} paper.`); setOpen(false); }}>
              <span className="bd-swatch" data-paper={p} />
              {PAPER_NAMES[p]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
