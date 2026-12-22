import { useEffect, type RefObject } from "react";
import type { ConstructionTool } from "@/lib/content/construction-schema";
import { moveItems } from "@/lib/domain/board/edit";
import { canMove, movePoint, removeObjects } from "@/lib/domain/board/geometry/build";
import { pan } from "@/lib/domain/board/view";
import { newItemId, type BoardStore } from "../engine/board";
import type { Pointers } from "../engine/pointers";
import { toolForKey } from "../tools/catalogue";
import { deletePicked } from "../tools/select";

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };

/** Keyboard shortcuts for the whole board page; never while something is being typed, or a button has the arrows. */
export function useKeys(board: BoardStore, pointers: RefObject<Pointers | null>, allowed: readonly ConstructionTool[] | null, within?: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      // A small board beside a question has the keys only while it is being used.
      if (within && !within.current?.contains(target)) return;
      if (target.closest("input, textarea, select, math-field, dialog, [contenteditable]")) return;
      const ctrl = e.ctrlKey || e.metaKey;
      const { doc, picked, geoPicked, mode, view } = board.state;
      const key = e.key;
      if (ctrl && key.toLowerCase() === "z") {
        e.preventDefault();
        return e.shiftKey ? board.redo() : board.undo();
      }
      if (ctrl && key.toLowerCase() === "y") {
        e.preventDefault();
        return board.redo();
      }
      if (ctrl && key.toLowerCase() === "a" && mode === "draw") {
        e.preventDefault();
        board.pick("pick");
        return board.set({ picked: new Set(doc.items.map((i) => i.id)), said: `${doc.items.length} picked.` });
      }
      if (ctrl && key.toLowerCase() === "d" && picked.size) {
        e.preventDefault();
        const copies = moveItems(doc.items.filter((i) => picked.has(i.id)).map((i) => ({ ...i, id: newItemId() })), new Set(), 0, 0);
        const ids = new Set(copies.map((c) => c.id));
        board.commit({ ...doc, items: [...doc.items, ...moveItems(copies, ids, 0.5, -0.5)] }, "Copied.");
        return board.set({ picked: ids });
      }
      if (ctrl || e.altKey) return;
      if (key === "Escape") {
        pointers.current?.tool.cancel?.(board);
        return board.set({ picked: new Set(), geoPicked: null });
      }
      if (key === "Delete" || key === "Backspace") {
        if (picked.size) return deletePicked(board);
        if (geoPicked) {
          board.commit({ ...doc, geo: removeObjects(doc.geo, [geoPicked]) }, "Removed.");
          board.set({ geoPicked: null });
        }
        return;
      }
      const arrow = ARROWS[key];
      if (arrow && !target.closest("button, a, [role=toolbar], [role=tablist], summary")) {
        e.preventDefault();
        const step = e.shiftKey ? 1 : 0.1;
        const [dx, dy] = [arrow[0] * step, arrow[1] * step];
        const object = doc.geo.find((o) => o.id === geoPicked);
        const at = object && board.shapes.get(object.id);
        if (picked.size) return board.commit({ ...doc, items: moveItems(doc.items, picked, dx, dy) }, "Moved.");
        if (object && canMove(object) && at?.k === "point") return board.commit({ ...doc, geo: movePoint(doc.geo, object.id, at.x + dx, at.y + dy) }, "Point moved.");
        return board.set({ view: pan(view, -arrow[0] * 60, arrow[1] * 60) });
      }
      if (key === "+" || key === "=") return board.zoom(1.25);
      if (key === "-") return board.zoom(0.8);
      if (key === " ") {
        if (target.closest("button, a, summary")) return;
        e.preventDefault();
        if (pointers.current) pointers.current.spaceHeld = true;
        return;
      }
      const tool = toolForKey(key, mode, allowed);
      if (tool) board.pick(tool);
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === " " && pointers.current) pointers.current.spaceHeld = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [board, pointers, allowed, within]);
}
