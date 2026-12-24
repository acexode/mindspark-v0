import { FEATURE_WORDS } from "@/lib/domain/board/graphs/features";
import { drawGraph } from "@/lib/domain/board/graphs/region";
import { holds } from "@/lib/domain/board/graphs/relation";
import { tidy } from "@/lib/domain/board/graphs/ticks";
import type { Ink } from "@/lib/domain/board/types";
import { toScreen } from "@/lib/domain/board/view";
import type { BoardStore } from "../engine/board";
import { graphWindow, shownGraphs } from "../engine/graphs";
import { tag } from "../engine/paint-graphs";
import { inkOf } from "../engine/palette";
import { toPixelSpace } from "../engine/scene";
import { panTool } from "./pan";
import type { Press, Tool } from "./tool";

/** A place being read, in graph units: a point of a curve, or a point of the paper tried in the inequalities. */
export type Traced = { x: number; y: number } & ({ curve: string; ink: Ink } | { fits: boolean });

/** How near a curve the hand has to be, in pixels, to read it: closer when the paper round it has something to say too. */
const [LOOSE, CLOSE] = [70, 16];

/** The point of a curve near a place, or that place tried in the inequalities. */
export function traceAt(board: BoardStore, at: Press): Traced | null {
  const { doc, view, size } = board.state;
  const scene = { doc, view, size, curves: board.curves };
  const shown = shownGraphs(scene);
  const shaded = shown.filter(({ graph }) => graph.op);
  const reach = shaded.length ? CLOSE : LOOSE;
  let best: (Traced & { off: number }) | null = null;
  const offer = (curve: string, ink: Ink, x: number, y: number) => {
    const p = toScreen(view, size, { x: x / doc.axes.x, y: y / doc.axes.y });
    const off = Math.hypot(p.x - at.s.x, p.y - at.s.y);
    if (off < reach && (!best || off < best.off)) best = { curve, ink, x, y, off };
  };
  const [x, y] = [at.p.x * doc.axes.x, at.p.y * doc.axes.y];
  for (const { curve, graph } of shown) {
    if (graph.k === "fn") {
      const height = graph.f(x);
      if (Number.isFinite(height)) offer(curve.id, curve.ink, x, height);
    } else if (graph.k === "up") {
      if (graph.op) offer(curve.id, curve.ink, graph.at, y);
    } else {
      for (const run of drawGraph(graph, graphWindow(scene), size.w, size.h).lines) for (let i = 0; i < run.length; i += 2) offer(curve.id, curve.ink, run[i]!, run[i + 1]!);
    }
  }
  if (best || !shaded.length) return best;
  // Half squares: numbers a student would put into the inequality by hand.
  const point = { x: (Math.round(at.p.x * 2) / 2) * doc.axes.x, y: (Math.round(at.p.y * 2) / 2) * doc.axes.y };
  return { ...point, fits: shaded.every(({ graph }) => holds(graph, point.x, point.y)) };
}

/** On a graph the hand also reads: near a curve the point under it says where it is; on a shaded sheet any point says whether it fits. */
export function traceTool(): Tool {
  const hand = panTool();
  let traced: Traced | null = null;
  return {
    ...hand,
    hint(board) {
      if (!board.state.doc.curves.length) return "Type an equation or an inequality to see its graph.";
      const shaded = shownGraphs({ doc: board.state.doc, curves: board.curves }).some(({ graph }) => graph.op);
      return shaded ? "Point anywhere to see if it fits. Drag to move the paper." : "Move along a curve to read it. Drag to move the paper.";
    },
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
      const { axes } = board.state.doc;
      const { palette, view, size } = scene;
      const { x, y } = traced;
      const p = toScreen(view, size, { x: x / axes.x, y: y / axes.y });
      const o = toScreen(view, size, { x: 0, y: 0 });
      const colour = "fits" in traced ? (traced.fits ? palette.good : palette.bad) : inkOf(palette, traced.ink);
      toPixelSpace(ctx, scene.ratio);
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
      ctx.strokeStyle = palette.sheet;
      ctx.lineWidth = 2;
      ctx.stroke();
      const place = `(${tidy(x)}, ${tidy(y)})`;
      if ("fits" in traced) return tag(ctx, scene, `${place} ${traced.fits ? "fits" : "doesn\u2019t fit"}`, p.x + 14, p.y - 20, colour, "left");
      const near = scene.features.find((f) => Math.abs((f.x - x) / axes.x) * view.scale < 6 && Math.abs((f.y - y) / axes.y) * view.scale < 12);
      tag(ctx, scene, near ? `(${tidy(near.x)}, ${tidy(near.y)}) ${FEATURE_WORDS[near.kind]}` : place, p.x + 14, p.y - 20, colour, "left");
    },
  };
}
