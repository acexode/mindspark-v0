"use client";

import { useEffect, useRef, useState } from "react";
import { MathBlock } from "@/components/ui/math-text";
import type { TextItem } from "@/lib/domain/board/types";
import { toScreen } from "@/lib/domain/board/view";
import { MathInput, type MathInputHandle } from "@/features/maths-workspace/components/math-input";
import { newItemId, type BoardStore, type Editing } from "../engine/board";
import { LINE_HEIGHT } from "../engine/paint-items";
import { measureMaths, measureText } from "../engine/measure";
import { useBoard } from "./use-board";

/** Maths labels as real maths over the canvas, and the box where a label is being typed. */
export function LabelLayer({ board }: { board: BoardStore }) {
  const doc = useBoard(board, (s) => s.doc);
  const view = useBoard(board, (s) => s.view);
  const size = useBoard(board, (s) => s.size);
  const editing = useBoard(board, (s) => s.editing);
  const maths = doc.items.filter((i): i is TextItem => i.k === "maths" && i.id !== editing?.id);

  return (
    <div className="bd-labels">
      {maths.map((item) => {
        const at = toScreen(view, size, item.at);
        return (
          <div key={item.id} className="bd-maths" data-ink={item.ink} style={{ transform: `translate(${at.x}px, ${at.y}px)`, fontSize: item.size * view.scale }} aria-hidden>
            <MathBlock latex={item.text} />
          </div>
        );
      })}
      {editing && <LabelEditor key={`${editing.k}${editing.id ?? ""}${editing.at.x},${editing.at.y}`} board={board} editing={editing} />}
    </div>
  );
}

function save(board: BoardStore, editing: Editing, text: string) {
  const { doc, ink } = board.state;
  const clean = text.replace(/\s+$/, "");
  if (board.state.editing !== editing) return;
  board.set({ editing: null });
  if (!clean.trim()) {
    if (editing.id) board.commit({ ...doc, items: doc.items.filter((i) => i.id !== editing.id) }, "Label removed.");
    return;
  }
  if (clean === editing.text) return;
  const box = editing.k === "text" ? measureText(clean, editing.size) : measureMaths(clean, editing.size);
  const items = editing.id
    ? doc.items.map((i) => (i.id === editing.id ? ({ ...i, text: clean, box } as TextItem) : i))
    : [...doc.items, { id: newItemId(), k: editing.k, ink, at: editing.at, text: clean, size: editing.size, box } satisfies TextItem];
  board.commit({ ...doc, items }, editing.k === "text" ? "Words added." : "Maths added.");
}

function LabelEditor({ board, editing }: { board: BoardStore; editing: Editing }) {
  const view = useBoard(board, (s) => s.view);
  const size = useBoard(board, (s) => s.size);
  const ink = useBoard(board, (s) => s.ink);
  const [text, setText] = useState(editing.text);
  const latest = useRef(text);
  latest.current = text;
  const words = useRef<HTMLTextAreaElement>(null);
  const field = useRef<MathInputHandle>(null);
  const box = useRef<HTMLDivElement>(null);
  const at = toScreen(view, size, editing.at);
  const px = editing.size * view.scale;

  useEffect(() => {
    words.current?.focus();
    // A press outside the box finishes the label.
    const away = (e: PointerEvent) => {
      const inside = box.current?.contains(e.target as Node) || (e.target as Element).closest?.(".ML__keyboard, math-field");
      if (!inside) save(board, editing, latest.current);
    };
    // Not the press that opened it.
    const timer = setTimeout(() => document.addEventListener("pointerdown", away, true), 0);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("pointerdown", away, true);
    };
  }, [board, editing]);

  if (editing.k === "text") {
    const lines = text.split("\n");
    return (
      <div ref={box} className="bd-editor" style={{ transform: `translate(${at.x}px, ${at.y}px)` }}>
        <textarea
          ref={words}
          className="bd-editor__words"
          data-ink={ink}
          aria-label="Words for the board"
          value={text}
          rows={lines.length}
          maxLength={600}
          style={{ fontSize: px, lineHeight: LINE_HEIGHT, width: `max(${3 * px}px, ${Math.max(...lines.map((l) => l.length)) * 0.56 + 1.4}em)` }}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) {
              e.preventDefault();
              e.stopPropagation();
              save(board, editing, text);
            }
          }}
        />
      </div>
    );
  }
  return (
    <div ref={box} className="bd-editor bd-editor--maths" style={{ transform: `translate(${Math.max(8, Math.min(at.x, size.w - 328))}px, ${Math.max(8, Math.min(at.y, size.h - 130))}px)` }}>
      <MathsField field={field} start={editing.text} onChange={setText} onDone={() => save(board, editing, latest.current)} />
      <div className="bd-editor__row">
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => board.set({ editing: null })}>
          Cancel
        </button>
        <button type="button" className="btn btn--primary btn--sm" onClick={() => save(board, editing, text)}>
          Put it on the board
        </button>
      </div>
    </div>
  );
}

/** The maths field, filled and focused once MathLive has loaded. */
function MathsField({ field, start, onChange, onDone }: { field: React.RefObject<MathInputHandle | null>; start: string; onChange(latex: string): void; onDone(): void }) {
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let tries = 0;
    const timer = setInterval(() => {
      tries += 1;
      if (wrap.current?.querySelector("math-field, .mw-input__plain") || tries > 60) {
        clearInterval(timer);
        if (start) field.current?.setValue(start);
        field.current?.focus();
      }
    }, 60);
    return () => clearInterval(timer);
  }, [field, start]);
  return (
    <div ref={wrap}>
      <MathInput ref={field} label="Maths for the board" onChange={onChange} onSubmit={onDone} />
    </div>
  );
}
