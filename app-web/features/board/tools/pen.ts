import { rubOut } from "@/lib/domain/board/edit";
import { MAX_ITEMS } from "@/lib/domain/board/schema";
import { pressureFromSpeed, pushPoint, rounded, thin } from "@/lib/domain/board/stroke";
import type { BoardDoc, Stroke } from "@/lib/domain/board/types";
import { MARKER_PX, newItemId, PEN_PX, type BoardStore } from "../engine/board";
import { paintItem } from "../engine/paint-items";
import { toPixelSpace } from "../engine/scene";
import type { Press, Tool } from "./tool";

/** Pen and highlighter. Shift keeps the highlighter level, for a line of writing. */
export function strokeTool(kind: "pen" | "marker"): Tool {
  let live: Stroke | null = null;

  const add = (board: BoardStore, at: Press) => {
    if (!live) return;
    const { pts, w } = live;
    const step = Math.hypot(at.p.x - pts.at(-3)!, at.p.y - pts.at(-2)!) / w;
    if (step < 0.12) return;
    const real = at.by === "pen" && at.pressure > 0;
    const y = kind === "marker" && at.shift ? pts[1]! : at.p.y;
    live = { ...live, pts: pushPoint(pts, at.p.x, y, real ? at.pressure : pressureFromSpeed(step), at.by === "mouse" ? 0.55 : 0.68) };
    board.repaint("live");
  };

  return {
    cursor: "crosshair",
    hint: () => (kind === "pen" ? "Draw or write. Two fingers move the paper." : "Drag over what matters. Hold Shift to keep it level."),
    down(board, at) {
      const { ink, marker, weight } = board.state;
      live = {
        id: newItemId(),
        k: kind,
        ink: kind === "pen" ? ink : marker,
        w: board.px(kind === "pen" ? PEN_PX[weight] : MARKER_PX[weight]),
        pts: [at.p.x, at.p.y, at.by === "pen" ? at.pressure : 0.5],
      };
      board.repaint("live");
    },
    move: add,
    up(board, at) {
      if (!live) return;
      // The eased line trails the pointer a little; the last piece takes it all the way there.
      const { pts } = live;
      const end = pts.length > 3 ? pushPoint(pts, at.p.x, kind === "marker" && at.shift ? pts[1]! : at.p.y, pts.at(-1)!, 1) : pts;
      const stroke = { ...live, pts: rounded(thin(end, board.px(0.22))) };
      live = null;
      const { doc } = board.state;
      if (doc.items.length >= MAX_ITEMS) return board.set({ said: "This board is full. Start another, or rub something out." });
      board.commit({ ...doc, items: [...doc.items, stroke] }, kind === "pen" ? "Pen stroke added." : "Highlighted.");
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

const RUBBER_PX = [9, 15, 28] as const;

export function rubberTool(): Tool {
  let before: BoardDoc | null = null;
  let at: Press | null = null;

  const rub = (board: BoardStore, press: Press) => {
    at = press;
    const { doc, weight } = board.state;
    const items = rubOut(doc.items, press.p, board.px(RUBBER_PX[weight]), newItemId);
    if (items !== doc.items) board.preview({ ...doc, items: [...items] });
    else board.repaint("live");
  };

  return {
    cursor: "none",
    hint: () => "Rub over what you want gone. Shapes and labels go in one touch.",
    down(board, press) {
      before = board.state.doc;
      rub(board, press);
    },
    move: rub,
    up(board) {
      const from = before;
      before = null;
      if (from && from !== board.state.doc) board.commit(board.state.doc, "Rubbed out.", from);
    },
    hover(board, press) {
      at = press;
      board.repaint("live");
    },
    cancel(board) {
      if (before) board.preview(before);
      before = at = null;
    },
    paint(ctx, scene, board) {
      if (!at) return;
      toPixelSpace(ctx, scene.ratio);
      ctx.beginPath();
      ctx.arc(at.s.x, at.s.y, RUBBER_PX[board.state.weight], 0, Math.PI * 2);
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = scene.palette.sheet;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = scene.palette.muted;
      ctx.stroke();
    },
  };
}
