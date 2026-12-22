import { functionOf, sample, type Fn, type ReadCurve } from "@/lib/domain/board/graphs/curve";
import { tidy } from "@/lib/domain/board/graphs/ticks";
import type { Curve } from "@/lib/domain/board/types";
import { toScreen, visibleBox } from "@/lib/domain/board/view";
import { inkOf } from "./palette";
import { toPixelSpace, type Ctx, type Scene } from "./scene";

const built = new WeakMap<ReadCurve, { plain: Fn | null; degrees: Fn | null }>();

/** The function of a curve, made once per reading. */
export function fnOf(curve: ReadCurve, degrees: boolean): Fn | null {
  let fns = built.get(curve);
  if (!fns) {
    fns = { plain: functionOf(curve, false), degrees: functionOf(curve, true) };
    built.set(curve, fns);
  }
  return degrees ? fns.degrees : fns.plain;
}

export function paintCurves(ctx: Ctx, scene: Scene) {
  toPixelSpace(ctx, scene.ratio);
  for (const curve of scene.doc.curves) if (!curve.hidden) paintCurve(ctx, scene, curve);
  paintFeatures(ctx, scene);
}

function paintCurve(ctx: Ctx, scene: Scene, curve: Curve) {
  const read = scene.curves[curve.latex];
  if (!read) return;
  const { doc, view, size, palette } = scene;
  const box = visibleBox(view, size);
  ctx.strokeStyle = inkOf(palette, curve.ink);
  ctx.lineWidth = 2.6;
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.beginPath();
  if (read.form === "x") {
    const x = toScreen(view, size, { x: read.at / doc.axes.x, y: 0 }).x;
    ctx.moveTo(x, 0);
    ctx.lineTo(x, size.h);
  } else {
    const fn = fnOf(read, Boolean(doc.degrees));
    if (!fn) return;
    const runs = sample(fn, box.minX * doc.axes.x, box.maxX * doc.axes.x, Math.min(1400, Math.ceil(size.w / 1.5)), box.minY * doc.axes.y, box.maxY * doc.axes.y);
    for (const run of runs) {
      for (let i = 0; i < run.length; i += 2) {
        const p = toScreen(view, size, { x: run[i]! / doc.axes.x, y: run[i + 1]! / doc.axes.y });
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
    }
  }
  ctx.stroke();
}

function paintFeatures(ctx: Ctx, scene: Scene) {
  const { doc, view, size, palette } = scene;
  const placed: Array<{ x: number; y: number }> = [];
  for (const f of scene.features) {
    const p = toScreen(view, size, { x: f.x / doc.axes.x, y: f.y / doc.axes.y });
    if (p.x < -20 || p.y < -20 || p.x > size.w + 20 || p.y > size.h + 20) continue;
    const curve = doc.curves.find((c) => c.id === f.curve);
    const colour = f.kind === "meet" || !curve ? palette.axis : inkOf(palette, curve.ink);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
    ctx.fillStyle = palette.sheet;
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = colour;
    ctx.stroke();
    // Labels step down out of each other's way.
    let ly = p.y + (f.kind === "lowest" ? 24 : -14);
    while (placed.some((q) => Math.abs(q.x - p.x) < 76 && Math.abs(q.y - ly) < 20)) ly += f.kind === "lowest" ? 20 : -20;
    placed.push({ x: p.x, y: ly });
    tag(ctx, scene, `(${tidy(f.x)}, ${tidy(f.y)})`, p.x, ly, colour);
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
