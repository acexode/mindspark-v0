import { drawGraph, lengthTo } from "@/lib/domain/board/graphs/region";
import { isStrict, type Graph } from "@/lib/domain/board/graphs/relation";
import { tidy } from "@/lib/domain/board/graphs/ticks";
import type { Curve } from "@/lib/domain/board/types";
import { toScreen } from "@/lib/domain/board/view";
import { graphWindow, shownGraphs } from "./graphs";
import { inkOf } from "./palette";
import { toPixelSpace, type Ctx, type Scene } from "./scene";

const DASH = [11, 8];

export function paintCurves(ctx: Ctx, scene: Scene) {
  toPixelSpace(ctx, scene.ratio);
  for (const { curve, graph } of shownGraphs(scene)) paintCurve(ctx, scene, curve, graph);
  paintFeatures(ctx, scene);
}

function paintCurve(ctx: Ctx, scene: Scene, curve: Curve, graph: Graph) {
  const { doc, view, size, palette } = scene;
  const dashed = graph.op !== undefined && isStrict(graph.op);
  ctx.strokeStyle = inkOf(palette, curve.ink);
  ctx.lineWidth = 2.6;
  ctx.lineJoin = "round";
  ctx.lineCap = dashed ? "butt" : "round";
  ctx.setLineDash(dashed ? DASH : []);
  for (const run of drawGraph(graph, graphWindow(scene), size.w, size.h).lines) {
    ctx.beginPath();
    for (let i = 0; i < run.length; i += 2) {
      const p = toScreen(view, size, { x: run[i]! / doc.axes.x, y: run[i + 1]! / doc.axes.y });
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    // Dashes are counted from the axis, or they would crawl along the line as the paper moves.
    if (dashed && graph.k === "fn") ctx.lineDashOffset = lengthTo(graph.f, run[0]!, view.scale / doc.axes.x, view.scale / doc.axes.y);
    if (dashed && graph.k === "up") ctx.lineDashOffset = -toScreen(view, size, { x: 0, y: 0 }).y;
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.lineDashOffset = 0;
}

function paintFeatures(ctx: Ctx, scene: Scene) {
  const { doc, view, size, palette } = scene;
  const placed: Array<{ x: number; y: number; of: string }> = [];
  for (const f of scene.features) {
    const p = toScreen(view, size, { x: f.x / doc.axes.x, y: f.y / doc.axes.y });
    if (p.x < -20 || p.y < -20 || p.x > size.w + 20 || p.y > size.h + 20) continue;
    const curve = doc.curves.find((c) => c.id === f.curve);
    const colour = f.kind === "meet" || f.kind === "corner" || !curve ? palette.axis : inkOf(palette, curve.ink);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
    ctx.fillStyle = palette.sheet;
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = colour;
    ctx.stroke();
    // A turning point on an axis is found twice and named once.
    const text = `(${tidy(f.x)}, ${tidy(f.y)})`;
    if (placed.some((q) => q.of === text)) continue;
    // Labels step down out of each other's way.
    let ly = p.y + (f.kind === "lowest" ? 24 : -21);
    while (placed.some((q) => Math.abs(q.x - p.x) < 76 && Math.abs(q.y - ly) < 20)) ly += f.kind === "lowest" ? 20 : -20;
    placed.push({ x: p.x, y: ly, of: text });
    tag(ctx, scene, text, p.x, ly, colour);
  }
}

/** A small label on a chip of paper, legible over grid and curves alike. */
export function tag(ctx: Ctx, { palette, size }: Pick<Scene, "palette" | "size">, text: string, x: number, y: number, colour: string, align: "center" | "left" = "center") {
  ctx.font = `600 12.5px ${palette.ui}`;
  const w = ctx.measureText(text).width + 14;
  const left = Math.min(size.w - w - 4, Math.max(4, align === "center" ? x - w / 2 : x));
  ctx.beginPath();
  ctx.roundRect(left, y - 11, w, 22, 7);
  ctx.fillStyle = palette.surface;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = colour;
  ctx.stroke();
  ctx.fillStyle = palette.text;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(text, left + 7, y + 0.5);
  ctx.textBaseline = "alphabetic";
}
