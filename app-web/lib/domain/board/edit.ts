import { densify, offSegment, rounded } from "./stroke";
import type { BoardItem, Ink, Stroke, Vec } from "./types";
import { union, type Box } from "./view";

/** Finding, moving, sizing and rubbing out what was drawn by hand. Every function returns new values. */
export function boxOf(item: BoardItem): Box {
  switch (item.k) {
    case "pen":
    case "marker": {
      const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
      for (let i = 0; i < item.pts.length; i += 3) {
        box.minX = Math.min(box.minX, item.pts[i]!);
        box.maxX = Math.max(box.maxX, item.pts[i]!);
        box.minY = Math.min(box.minY, item.pts[i + 1]!);
        box.maxY = Math.max(box.maxY, item.pts[i + 1]!);
      }
      const r = item.w / 2;
      return { minX: box.minX - r, minY: box.minY - r, maxX: box.maxX + r, maxY: box.maxY + r };
    }
    case "text":
    case "maths":
      return { minX: item.at.x, maxX: item.at.x + item.box.w, minY: item.at.y - item.box.h, maxY: item.at.y };
    default:
      return { minX: Math.min(item.a.x, item.b.x), maxX: Math.max(item.a.x, item.b.x), minY: Math.min(item.a.y, item.b.y), maxY: Math.max(item.a.y, item.b.y) };
  }
}

export const boxOfAll = (items: readonly BoardItem[]) => union(items.map(boxOf));

/** Whether a press within `reach` of a place is on the item (on the line of a shape; anywhere on text). */
export function hits(item: BoardItem, p: Vec, reach: number): boolean {
  const b = boxOf(item);
  if (p.x < b.minX - reach || p.x > b.maxX + reach || p.y < b.minY - reach || p.y > b.maxY + reach) return false;
  switch (item.k) {
    case "text":
    case "maths":
      return true;
    case "line":
    case "arrow":
      return offSegment(p.x, p.y, item.a.x, item.a.y, item.b.x, item.b.y) <= reach + item.w / 2;
    case "rect":
      return Math.min(p.x - b.minX, b.maxX - p.x, p.y - b.minY, b.maxY - p.y) <= reach;
    case "ellipse": {
      const rx = Math.max((b.maxX - b.minX) / 2, 0.01);
      const ry = Math.max((b.maxY - b.minY) / 2, 0.01);
      const out = Math.hypot((p.x - (b.minX + b.maxX) / 2) / rx, (p.y - (b.minY + b.maxY) / 2) / ry);
      return Math.abs(out - 1) * Math.min(rx, ry) <= reach;
    }
    default: {
      const { pts, w } = item;
      if (pts.length === 3) return Math.hypot(pts[0]! - p.x, pts[1]! - p.y) <= reach + w / 2;
      for (let i = 3; i < pts.length; i += 3) if (offSegment(p.x, p.y, pts[i - 3]!, pts[i - 2]!, pts[i]!, pts[i + 1]!) <= reach + w / 2) return true;
      return false;
    }
  }
}

export const itemAt = (items: readonly BoardItem[], p: Vec, reach: number) => items.findLast((item) => hits(item, p, reach)) ?? null;

/** Items lying wholly inside a dragged box. */
export function itemsIn(items: readonly BoardItem[], box: Box): BoardItem[] {
  return items.filter((item) => {
    const b = boxOf(item);
    return b.minX >= box.minX && b.maxX <= box.maxX && b.minY >= box.minY && b.maxY <= box.maxY;
  });
}

type Map2 = (p: Vec) => Vec;
function mapped(item: BoardItem, f: Map2, scale: number): BoardItem {
  switch (item.k) {
    case "pen":
    case "marker": {
      const pts = [...item.pts];
      for (let i = 0; i < pts.length; i += 3) {
        const p = f({ x: pts[i]!, y: pts[i + 1]! });
        pts[i] = p.x;
        pts[i + 1] = p.y;
      }
      return { ...item, pts: rounded(pts) };
    }
    case "text":
    case "maths":
      return { ...item, at: f(item.at), size: item.size * scale, box: { w: item.box.w * scale, h: item.box.h * scale } };
    default:
      return { ...item, a: f(item.a), b: f(item.b) };
  }
}

export function moveItems(items: readonly BoardItem[], ids: ReadonlySet<string>, dx: number, dy: number): BoardItem[] {
  return items.map((item) => (ids.has(item.id) ? mapped(item, (p) => ({ x: p.x + dx, y: p.y + dy }), 1) : item));
}

export type Corner = "nw" | "ne" | "sw" | "se";

/** Sizes a selection from one corner, the opposite one staying put. Text keeps its shape, so it takes one factor. */
export function resizeItems(items: readonly BoardItem[], ids: ReadonlySet<string>, box: Box, corner: Corner, to: Vec): BoardItem[] {
  const anchor = { x: corner.endsWith("w") ? box.maxX : box.minX, y: corner.startsWith("n") ? box.minY : box.maxY };
  const from = { x: corner.endsWith("w") ? box.minX : box.maxX, y: corner.startsWith("n") ? box.maxY : box.minY };
  const ratio = (now: number, was: number) => (Math.abs(was) < 1e-6 ? 1 : Math.max(0.05, now / was));
  let sx = ratio(to.x - anchor.x, from.x - anchor.x);
  let sy = ratio(to.y - anchor.y, from.y - anchor.y);
  if (items.some((i) => ids.has(i.id) && (i.k === "text" || i.k === "maths"))) sx = sy = Math.max(sx, sy);
  return items.map((item) => (ids.has(item.id) ? mapped(item, (p) => ({ x: anchor.x + (p.x - anchor.x) * sx, y: anchor.y + (p.y - anchor.y) * sy }), Math.sqrt(sx * sy)) : item));
}

export function inkItems(items: readonly BoardItem[], ids: ReadonlySet<string>, ink: Ink): BoardItem[] {
  return items.map((item) => (ids.has(item.id) && item.k !== "marker" ? { ...item, ink } : item));
}

/**
 * The rubber: pen and highlighter strokes lose only the part under it, as on paper; shapes and labels go whole.
 * Returns the same list when nothing was touched.
 */
export function rubOut(items: readonly BoardItem[], p: Vec, radius: number, newId: () => string): readonly BoardItem[] {
  if (!items.some((item) => hits(item, p, radius))) return items;
  return items.flatMap((item): BoardItem[] => {
    if (!hits(item, p, radius)) return [item];
    return item.k === "pen" || item.k === "marker" ? cut(item, p, radius, newId) : [];
  });
}

function cut(stroke: Stroke, p: Vec, radius: number, newId: () => string): Stroke[] {
  const pts = stroke.pts.length <= 6 ? straightFill(stroke.pts, radius / 2) : densify(stroke.pts, radius / 2);
  const pieces: number[][] = [];
  let run: number[] = [];
  for (let i = 0; i < pts.length; i += 3) {
    if (Math.hypot(pts[i]! - p.x, pts[i + 1]! - p.y) <= radius + stroke.w / 2) {
      if (run.length > 3) pieces.push(run);
      run = [];
    } else run.push(pts[i]!, pts[i + 1]!, pts[i + 2]!);
  }
  if (run.length > 3) pieces.push(run);
  return pieces.map((piece, i) => ({ ...stroke, id: i === 0 ? stroke.id : newId(), pts: rounded(piece) }));
}

function straightFill(pts: readonly number[], gap: number): number[] {
  if (pts.length < 6) return [...pts];
  const [ax, ay, ap, bx, by, bp] = pts as [number, number, number, number, number, number];
  const steps = Math.min(400, Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / gap)));
  return Array.from({ length: steps + 1 }, (_, i) => i / steps).flatMap((t) => [ax + (bx - ax) * t, ay + (by - ay) * t, ap + (bp - ap) * t]);
}
