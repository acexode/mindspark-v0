"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { ArrowLeft, ChatCircleDots, ListBullets, X } from "@phosphor-icons/react";
import { summarise } from "@/lib/domain/board/describe";
import type { CurveReading } from "@/lib/domain/board/graphs/read";
import { boxOfDoc } from "@/lib/domain/board/miniature";
import type { Board } from "@/lib/domain/board/types";
import type { NotesReadiness } from "@/lib/server/board/notes";
import { BoardStore, type Mode } from "../engine/board";
import type { Pointers } from "../engine/pointers";
import { FIRST_TOOL } from "../tools/catalogue";
import { AskTutor, NotePins, type PlacedNotes } from "./ask-tutor";
import { BoardSurface } from "./board-surface";
import { GeometryForm } from "./geometry-form";
import { GraphPanel } from "./graph-panel";
import { Hint } from "./hint";
import { ObjectList } from "./object-list";
import { SheetActions } from "./sheet-actions";
import { Tray } from "./tray";
import { SAVE_WORDS, useAutosave } from "./use-autosave";
import { useBoard } from "./use-board";
import { useKeys } from "./use-keys";
import { ZoomDial } from "./zoom-dial";

const MODES: Array<{ id: Mode; label: string }> = [
  { id: "draw", label: "Draw" },
  { id: "geometry", label: "Geometry" },
  { id: "graph", label: "Graphs" },
];

interface Props {
  start: Board;
  readings: Record<string, CurveReading>;
  backHref: string;
  /** Whether the tutor can look at a drawing just now. */
  tutor: NotesReadiness;
}

const firstMode = (b: Board): Mode => (b.doc.curves.length > 0 && b.doc.items.length === 0 ? "graph" : b.doc.geo.length > 0 && b.doc.items.length === 0 ? "geometry" : "draw");

/** One board, filling the page: the sheet, the tray under it, and a panel for what the sheet holds. */
export function BoardRoom({ start, readings, backHref, tutor }: Props) {
  const [board] = useState(() => {
    const mode = firstMode(start);
    return new BoardStore(start.doc, { readings, mode, tool: FIRST_TOOL[mode] });
  });
  const pointers = useRef<Pointers | null>(null);
  const [title, setTitle] = useState(start.title);
  const [panel, setPanel] = useState<"list" | "tutor" | null>(null);
  const [placed, setPlaced] = useState<PlacedNotes | null>(null);
  const [note, setNote] = useState<number | null>(null);
  const target = useMemo(() => ({ id: start.id, rev: start.rev, link: start.link }), [start]);
  const save = useAutosave(board, target, title);
  const mode = useBoard(board, (s) => s.mode);
  const doc = useBoard(board, (s) => s.doc);
  const said = useBoard(board, (s) => s.said);
  const summary = summarise(doc, useBoard(board, (s) => s.readings));
  useKeys(board, pointers, null);

  // Graphs need their panel; on a wide screen the others leave the sheet clear until asked.
  useEffect(() => {
    // On a phone the panel covers half the graph, so it opens by itself only when there is nothing to see yet.
    if (mode === "graph" && (window.matchMedia("(min-width: 1024px)").matches || board.state.doc.curves.length === 0)) setPanel("list");
  }, [mode, board]);

  const setMode = (next: Mode) => {
    board.set({ mode: next, tool: FIRST_TOOL[next], picked: new Set(), geoPicked: null, editing: null });
    if (next !== "graph") setPanel(null);
  };

  const heading = panel === "tutor" ? "Ask about my drawing" : mode === "graph" ? "Graphs" : mode === "geometry" ? "Points and lines" : "On this board";

  return (
    <div className="bd-room" data-mode={mode} data-panel={panel ?? undefined}>
      <header className="bd-top">
        <Link className="bd-top__back" href={backHref as Route} aria-label="My boards">
          <ArrowLeft size={20} aria-hidden />
        </Link>
        <div className="bd-top__name">
          <input aria-label="Name of this board" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} onBlur={() => !title.trim() && setTitle(start.title)} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
          <span className="bd-top__save" data-state={save} role={save === "stale" || save === "too-big" ? "alert" : undefined}>
            {SAVE_WORDS[save]}
          </span>
        </div>
        <div className="bd-modes" role="group" aria-label="What to do on the board">
          {MODES.map((m) => (
            <button key={m.id} type="button" aria-pressed={mode === m.id} onClick={() => setMode(m.id)}>
              {m.label}
            </button>
          ))}
        </div>
        <SheetActions board={board} title={title}>
          <button type="button" className="bd-act" aria-expanded={panel === "tutor"} onClick={() => setPanel(panel === "tutor" ? null : "tutor")} aria-label="Ask about my drawing" title="Ask about my drawing">
            <ChatCircleDots size={20} aria-hidden />
          </button>
          <button type="button" className="bd-act" aria-expanded={panel === "list"} onClick={() => setPanel(panel === "list" ? null : "list")} aria-label="What is on the board" title="What is on the board">
            <ListBullets size={20} aria-hidden />
          </button>
        </SheetActions>
      </header>

      <div className="bd-stage">
        <BoardSurface board={board} home={boxOfDoc(start.doc, readings)} label={summary} describedBy="bd-objects" onPointers={(p) => void (pointers.current = p)}>
          <Hint board={board} pointers={pointers} />
          {placed && <NotePins board={board} placed={placed} open={note} onOpen={setNote} />}
        </BoardSurface>
        <Tray board={board} allowed={null} />
        <ZoomDial board={board} />
      </div>

      <aside className="bd-side" aria-label={heading} hidden={!panel}>
        <div className="bd-side__head">
          <h2>{heading}</h2>
          <button type="button" className="bd-act" aria-label="Close this panel" onClick={() => setPanel(null)}>
            <X size={18} aria-hidden />
          </button>
        </div>
        {panel === "tutor" && (
          <AskTutor board={board} boardId={start.id} readiness={tutor} withQuestion={start.link?.kind === "question" || start.link?.kind === "workspace"} placed={placed} open={note} onNotes={(n) => { setPlaced(n); setNote(null); }} onOpen={setNote} />
        )}
        {panel === "list" && mode === "graph" && <GraphPanel board={board} />}
        {panel === "list" && mode === "geometry" && <GeometryForm board={board} allowed={null} />}
        {panel === "list" && mode !== "graph" && <ObjectList board={board} kinds={mode === "geometry" ? ["geo"] : undefined} empty={mode === "geometry" ? "No points yet. Mark one on the paper, or add one by typing." : "Nothing drawn yet. Pick up the pen and start."} />}
      </aside>
      {/* Always there for a screen reader, whatever panel is open. */}
      <div className="sr-only" id="bd-objects">
        {summary}
      </div>
      <p className="sr-only" role="status">
        {said}
      </p>
    </div>
  );
}
