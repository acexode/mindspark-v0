"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { ArrowsOut, X } from "@phosphor-icons/react";
import { summarise } from "@/lib/domain/board/describe";
import { boxOfDoc } from "@/lib/domain/board/miniature";
import { emptyDoc, type BoardLink } from "@/lib/domain/board/types";
import { BoardStore } from "../engine/board";
import type { Pointers } from "../engine/pointers";
import { openSketch, type OpenSketch } from "../server/board-actions";
import { BoardSurface } from "./board-surface";
import { SheetActions } from "./sheet-actions";
import { Tray } from "./tray";
import { SAVE_WORDS, useAutosave } from "./use-autosave";
import { useBoard } from "./use-board";
import { useKeys } from "./use-keys";

/** A small board docked beside a question, kept with that question. */
export default function SketchPad({ link, onClose }: { link: BoardLink; onClose(): void }) {
  const [opened, setOpened] = useState<OpenSketch | "failed" | null>(null);
  const { kind, ref } = link;
  useEffect(() => {
    let alive = true;
    void openSketch({ kind, ref })
      .then((o) => alive && setOpened(o ?? "failed"))
      .catch(() => alive && setOpened("failed"));
    document.documentElement.dataset.sketch = "open";
    return () => {
      alive = false;
      delete document.documentElement.dataset.sketch;
    };
  }, [kind, ref]);

  return (
    <aside className="bd-pad" aria-label="Sketch for this question">
      {opened && opened !== "failed" ? (
        <Pad key={opened.id} sketch={opened} onClose={onClose} />
      ) : (
        <div className="bd-pad__wait">
          <p role="status">{opened === "failed" ? "The board could not be opened. Try again in a moment." : "Getting the paper…"}</p>
          <button type="button" className="btn btn--ghost btn--sm" onClick={onClose}>
            Close
          </button>
        </div>
      )}
    </aside>
  );
}

function Pad({ sketch, onClose }: { sketch: OpenSketch; onClose(): void }) {
  const [board] = useState(() => new BoardStore(sketch.board?.doc ?? emptyDoc("squared"), { readings: sketch.readings }));
  const target = useMemo(() => ({ id: sketch.id, rev: sketch.board?.rev ?? 0, link: sketch.link }), [sketch]);
  const save = useAutosave(board, target, sketch.board?.title ?? "Sketch");
  const doc = useBoard(board, (s) => s.doc);
  const said = useBoard(board, (s) => s.said);
  const pointers = useRef<Pointers | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  useKeys(board, pointers, null, wrap);
  const started = Boolean(sketch.board) || doc.items.length > 0;

  return (
    <div ref={wrap} className="bd-pad__room">
      <header className="bd-pad__head">
        <span className="bd-top__save" data-state={save}>
          {started ? SAVE_WORDS[save] : "Kept with this question"}
        </span>
        <SheetActions board={board} title="Sketch">
          {started && save === "saved" && (
            <Link className="bd-act" href={`/board/${sketch.id}` as Route} aria-label="Open as a full board" title="Open as a full board">
              <ArrowsOut size={20} aria-hidden />
            </Link>
          )}
          <button type="button" className="bd-act" aria-label="Put the sketch away" title="Put away" onClick={onClose}>
            <X size={20} aria-hidden />
          </button>
        </SheetActions>
      </header>
      <div className="bd-stage">
        <BoardSurface board={board} home={boxOfDoc(doc)} label={summarise(doc)} wheelPans={false} onPointers={(p) => void (pointers.current = p)} />
        <Tray board={board} allowed={null} compact />
      </div>
      <p className="sr-only" role="status">
        {said}
      </p>
    </div>
  );
}
