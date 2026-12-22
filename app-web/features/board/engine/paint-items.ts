import { halfWidth, outline } from "@/lib/domain/board/stroke";
import type { BoardItem, BoxItem, LineItem, Stroke, TextItem } from "@/lib/domain/board/types";
import { inkOf, type Palette } from "./palette";
import { toPaperSpace, toPixelSpace, type Ctx, type Scene } from "./scene";
import { toScreen } from "@/lib/domain/board/view";

/** A stroke's body never changes, so it is worked out once and kept for as long as the stroke lives. */
const bodies = new WeakMap<Stroke, Path2D>();

export function strokePath(stroke: Pick<Stroke, "k" | "pts" | "w">): Path2D {
  const path = new Path2D();
  const { pts, w } = stroke;
  if (stroke.k === "marker") {
    path.moveTo(pts[0]!, pts[1]!);
    if (pts.length === 3) path.lineTo(pts[0]! + 0.01, pts[1]!);
    for (let i = 3; i < pts.length - 3; i += 3) path.quadraticCurveTo(pts[i]!, pts[i + 1]!, (pts[i]! + pts[i + 3]!) / 2, (pts[i + 1]! + pts[i + 4]!) / 2);
    if (pts.length > 3) path.lineTo(pts.at(-3)!, pts.at(-2)!);
    return path;
  }
  const edge = outline(pts, w);
  if (edge.length < 6) {
    path.arc(pts[0]!, pts[1]!, halfWidth(w, 0.7), 0, Math.PI * 2);
    return path;
  }
  const n = edge.length;
  path.moveTo((edge[n - 2]! + edge[0]!) / 2, (edge[n - 1]! + edge[1]!) / 2);
  for (let i = 0; i < n; i += 2) path.quadraticCurveTo(edge[i]!, edge[i + 1]!, (edge[i]! + edge[(i + 2) % n]!) / 2, (edge[i + 1]! + edge[(i + 3) % n]!) / 2);
  path.closePath();
  return path;
}

function bodyOf(stroke: Stroke): Path2D {
  let path = bodies.get(stroke);
  if (!path) {
    path = strokePath(stroke);
    bodies.set(stroke, path);
  }
  return path;
}

/** Highlighter first, so it always lies under the ink. */
export function paintItems(ctx: Ctx, scene: Scene, items: readonly BoardItem[] = scene.doc.items) {
  const shown = scene.hidden?.size ? items.filter((i) => !scene.hidden?.has(i.id)) : items;
  for (const item of shown) if (item.k === "marker") paintItem(ctx, scene, item);
  for (const item of shown) if (item.k !== "marker") paintItem(ctx, scene, item);
}

export function paintItem(ctx: Ctx, scene: Scene, item: BoardItem) {
  const colour = inkOf(scene.palette, item.ink);
  const pen = () => {
    toPaperSpace(ctx, scene);
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.fillStyle = ctx.strokeStyle = colour;
  };
  switch (item.k) {
    case "text":
      return paintText(ctx, scene, item, colour);
    case "maths":
      return; // laid over the canvas as real maths; a saved picture adds it with paint-maths.ts
    case "pen":
      pen();
      return ctx.fill(bodyOf(item));
    case "marker":
      pen();
      ctx.lineWidth = item.w;
      return ctx.stroke(bodyOf(item));
    case "rect":
    case "ellipse":
      pen();
      paintBox(ctx, item);
      return;
    default:
      pen();
      ctx.lineWidth = item.w;
      ctx.beginPath();
      ctx.moveTo(item.a.x, item.a.y);
      ctx.lineTo(item.b.x, item.b.y);
      if (item.k === "arrow") arrowHead(ctx, item);
      ctx.stroke();
  }
}

function paintBox(ctx: Ctx, { k, a, b, w }: BoxItem) {
  ctx.lineWidth = w;
  ctx.beginPath();
  if (k === "rect") ctx.roundRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y), 0.06);
  else ctx.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(b.x - a.x) / 2, Math.abs(b.y - a.y) / 2, 0, 0, Math.PI * 2);
  ctx.stroke();
}

function arrowHead(ctx: Ctx, { a, b, w }: LineItem) {
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const size = Math.min(0.22 + w * 3, Math.hypot(b.x - a.x, b.y - a.y) * 0.5);
  for (const side of [-0.46, 0.46]) {
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(b.x - Math.cos(angle + side) * size, b.y - Math.sin(angle + side) * size);
  }
}

export const LINE_HEIGHT = 1.28;
export const textFont = (px: number, palette: Pick<Palette, "hand">) => `400 ${px}px ${palette.hand}`;

function paintText(ctx: Ctx, scene: Scene, item: TextItem, colour: string) {
  toPixelSpace(ctx, scene.ratio);
  const px = item.size * scene.view.scale;
  const at = toScreen(scene.view, scene.size, item.at);
  ctx.font = textFont(px, scene.palette);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = colour;
  item.text.split("\n").forEach((line, i) => ctx.fillText(line, at.x, at.y + px * (0.95 + i * LINE_HEIGHT)));
}
