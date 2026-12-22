import { FEATURE_WORDS } from "@/lib/domain/board/graphs/features";
import { tidy } from "@/lib/domain/board/graphs/ticks";
import type { Vec } from "@/lib/domain/board/types";
import { pan, toScreen } from "@/lib/domain/board/view";
import type { BoardStore } from "../engine/board";
import { fnOf, tag } from "../engine/paint-graphs";
import { inkOf } from "../engine/palette";
import { toPixelSpace } from "../engine/scene";
import type { Press, Tool } from "./tool";

export function panTool(): Tool {
  let last: Vec | null = null;
  return {
    cursor: "grab",
    hint: () => "Drag to move the paper. Pinch, or hold Ctrl and scroll, to zoom.",
    down: (_board, at) => void (last = at.s),
    move(board, at) {
      if (last) board.set({ view: pan(board.state.view, at.s.x - last.x, at.s.y - last.y) });
      last = at.s;
    },
    up: () => void (last = null),
    cancel: () => void (last = null),
  };
}

export interface Traced {
  curve: string;
  x: number;
  y: number;
}

/** The point of a curve straight above or below a place, if the curve passes near. In graph units. */
export function traceAt(board: BoardStore, at: Press): Traced | null {
  const { doc, view, size } = board.state;
  const curves = board.curves;
  let best: (Traced & { off: number }) | null = null;
  for (const curve of doc.curves) {
    const read = curves[curve.latex];
    if (!read || curve.hidden || read.form === "x") continue;
    const x = at.p.x * doc.axes.x;
    const y = fnOf(read, Boolean(doc.degrees))?.(x) ?? NaN;
    if (Number.isNaN(y)) continue;
    const off = Math.abs(toScreen(view, size, { x: at.p.x, y: y / doc.axes.y }).y - at.s.y);
    if (off < 70 && (!best || off < best.off)) best = { curve: curve.id, x, y, off };
  }
  return best;
}

/** On a graph the hand also reads: hold it near a curve and the point under it says where it is. */
export function traceTool(): Tool {
  const hand = panTool();
  let traced: Traced | null = null;
  return {
    ...hand,
    hint: (board) => (board.state.doc.curves.length ? "Move along a curve to read it. Drag to move the paper." : "Type an equation to see its graph."),
    hover(board, at) {
      traced = at ? traceAt(board, at) : null;
      board.repaint("live");
    },
    down(board, at) {
      traced = traceAt(board, at);
      hand.down?.(board, at);
    },
    paint(ctx, scene, board) {
      if (!traced) return;
      const { doc } = board.state;
      const curve = doc.curves.find((c) => c.id === traced?.curve);
      if (!curve) return;
      toPixelSpace(ctx, scene.ratio);
      const colour = inkOf(scene.palette, curve.ink);
      const p = toScreen(scene.view, scene.size, { x: traced.x / doc.axes.x, y: traced.y / doc.axes.y });
      const o = toScreen(scene.view, scene.size, { x: 0, y: 0 });
      ctx.save();
      ctx.setLineDash([3, 5]);
      ctx.strokeStyle = colour;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(p.x, o.y);
      ctx.lineTo(p.x, p.y);
      ctx.lineTo(o.x, p.y);
      ctx.stroke();
      ctx.restore();
      ctx.beginPath();
      ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
      ctx.fillStyle = colour;
      ctx.fill();
      ctx.strokeStyle = scene.palette.sheet;
      ctx.lineWidth = 2;
      ctx.stroke();
      const near = scene.features.find((f) => Math.abs(f.x / doc.axes.x - traced!.x / doc.axes.x) * scene.view.scale < 6 && Math.abs(f.y / doc.axes.y - traced!.y / doc.axes.y) * scene.view.scale < 12);
      tag(ctx, scene, near ? `(${tidy(near.x)}, ${tidy(near.y)}) ${FEATURE_WORDS[near.kind]}` : `(${tidy(traced.x)}, ${tidy(traced.y)})`, p.x + 14, p.y - 20, colour, "left");
    },
  };
}
