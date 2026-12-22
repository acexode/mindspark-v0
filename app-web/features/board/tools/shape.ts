import type { BoxItem, LineItem, Vec } from "@/lib/domain/board/types";
import { newItemId, SHAPE_PX, type BoardStore } from "../engine/board";
import { paintItem } from "../engine/paint-items";
import type { Tool } from "./tool";

type Kind = "line" | "arrow" | "rect" | "ellipse";
const NAMES: Record<Kind, string> = { line: "Line", arrow: "Arrow", rect: "Rectangle", ellipse: "Ellipse" };

/** Lines, arrows and boxes, pressed at one end and let go at the other. Shift makes 15° steps, squares and circles. */
export function shapeTool(kind: Kind): Tool {
  let live: LineItem | BoxItem | null = null;
  const straight = kind === "line" || kind === "arrow";

  const settle = (a: Vec, b: Vec, shift: boolean): Vec => {
    if (!shift) return b;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    if (!straight) {
      const side = Math.max(Math.abs(dx), Math.abs(dy));
      return { x: a.x + side * (Math.sign(dx) || 1), y: a.y + side * (Math.sign(dy) || 1) };
    }
    const step = Math.PI / 12;
    const angle = Math.round(Math.atan2(dy, dx) / step) * step;
    const length = Math.hypot(dx, dy);
    return { x: a.x + Math.cos(angle) * length, y: a.y + Math.sin(angle) * length };
  };

  return {
    cursor: "crosshair",
    hint: () => (straight ? "Press at one end, let go at the other. Shift keeps it to neat angles." : `Drag from corner to corner. Shift makes a ${kind === "rect" ? "square" : "circle"}.`),
    down(board, at) {
      const { ink, weight } = board.state;
      live = { id: newItemId(), k: kind, ink, w: board.px(SHAPE_PX[weight]), a: at.p, b: at.p } as LineItem | BoxItem;
    },
    move(board, at) {
      if (!live) return;
      live = { ...live, b: settle(live.a, at.p, at.shift) };
      board.repaint("live");
    },
    up(board: BoardStore) {
      const made = live;
      live = null;
      if (!made || Math.hypot(made.b.x - made.a.x, made.b.y - made.a.y) < board.px(6)) return board.repaint("live");
      const { doc } = board.state;
      board.commit({ ...doc, items: [...doc.items, made] }, `${NAMES[kind]} added.`);
    },
    cancel(board) {
      live = null;
      board.repaint("live");
    },
    paint(ctx, scene) {
      if (live) paintItem(ctx, scene, live);
    },
  };
}
