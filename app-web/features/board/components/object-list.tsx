"use client";

import { useMemo } from "react";
import { Trash } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import { describeBoard, type Listed } from "@/lib/domain/board/describe";
import { evaluate } from "@/lib/domain/board/geometry/evaluate";
import { removeObjects } from "@/lib/domain/board/geometry/build";
import { textToSpeech } from "@/lib/domain/read-aloud/text";
import type { BoardStore } from "../engine/board";
import { useBoard } from "./use-board";

/**
 * The board in words, always up to date: how someone who cannot see the drawing reads it, and a way to pick or remove
 * anything on it without a pointer.
 */
export function ObjectList({ board, kinds, id, empty = "Nothing here yet." }: { board: BoardStore; kinds?: ReadonlyArray<Listed["kind"]>; id?: string; empty?: string }) {
  const doc = useBoard(board, (s) => s.doc);
  const readings = useBoard(board, (s) => s.readings);
  const picked = useBoard(board, (s) => s.picked);
  const geoPicked = useBoard(board, (s) => s.geoPicked);
  const list = useMemo(() => describeBoard(doc, evaluate(doc.geo), readings).filter((l) => !kinds || kinds.includes(l.kind)), [doc, kinds, readings]);

  const choose = (l: Listed) => {
    if (l.kind === "item") {
      board.set({ mode: "draw", tool: "pick", picked: new Set([l.id]), geoPicked: null });
    } else if (l.kind === "geo") board.set({ mode: "geometry", tool: "move", geoPicked: l.id, picked: new Set() });
    else board.set({ mode: "graph", tool: "trace" });
  };
  const remove = (l: Listed) => {
    const next =
      l.kind === "item"
        ? { ...doc, items: doc.items.filter((i) => i.id !== l.id) }
        : l.kind === "geo"
          ? { ...doc, geo: removeObjects(doc.geo, [l.id]) }
          : { ...doc, curves: doc.curves.filter((c) => c.id !== l.id) };
    board.commit(next, "Removed.");
  };

  if (list.length === 0) return <p id={id} className="bd-list__empty">{empty}</p>;
  return (
    <ul id={id} className="bd-list">
      {list.map((l) => (
        <li key={`${l.kind}-${l.id}`} className="bd-list__row" data-on={picked.has(l.id) || geoPicked === l.id || undefined}>
          <button type="button" className="bd-list__pick" onClick={() => choose(l)} aria-pressed={picked.has(l.id) || geoPicked === l.id}>
            <span className="bd-list__name">
              <MathText text={l.name} />
            </span>
            <span className="bd-list__detail">{l.detail}</span>
          </button>
          {l.given ? (
            <span className="bd-list__given">given</span>
          ) : (
            <button type="button" className="bd-list__remove" aria-label={`Remove ${textToSpeech(l.name)}`} onClick={() => remove(l)}>
              <Trash size={16} aria-hidden />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
