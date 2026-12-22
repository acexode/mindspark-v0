import type { Vec } from "./types";

/** Where the window onto the paper is: the paper point at its centre, and how many pixels one square takes. */
export interface View {
  cx: number;
  cy: number;
  scale: number;
}
export interface Size {
  w: number;
  h: number;
}
export interface Box {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export const HOME: View = { cx: 0, cy: 0, scale: 40 };
export const MIN_SCALE = 6;
export const MAX_SCALE = 320;

export const toScreen = (view: View, size: Size, p: Vec): Vec => ({ x: size.w / 2 + (p.x - view.cx) * view.scale, y: size.h / 2 - (p.y - view.cy) * view.scale });
export const toPaper = (view: View, size: Size, p: Vec): Vec => ({ x: view.cx + (p.x - size.w / 2) / view.scale, y: view.cy - (p.y - size.h / 2) / view.scale });

export const clampScale = (s: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, s));

export function pan(view: View, dx: number, dy: number): View {
  return { ...view, cx: view.cx - dx / view.scale, cy: view.cy + dy / view.scale };
}

/** Zooms so that the paper under `at` (screen pixels) stays under it. */
export function zoomAt(view: View, size: Size, at: Vec, factor: number): View {
  const scale = clampScale(view.scale * factor);
  const p = toPaper(view, size, at);
  return { scale, cx: p.x - (at.x - size.w / 2) / scale, cy: p.y + (at.y - size.h / 2) / scale };
}

/** The view that shows a whole box, with a margin in pixels, never closer than `maxScale`. */
export function fit(box: Box | null, size: Size, margin = 48, maxScale = 56): View {
  if (!box || size.w <= 0 || size.h <= 0) return HOME;
  const w = Math.max(box.maxX - box.minX, 0.5);
  const h = Math.max(box.maxY - box.minY, 0.5);
  const scale = clampScale(Math.min((size.w - margin * 2) / w, (size.h - margin * 2) / h, maxScale));
  return { cx: (box.minX + box.maxX) / 2, cy: (box.minY + box.maxY) / 2, scale };
}

/** As `fit`, but clear of what covers the window: the hint at its head and the tray at its foot. */
export function fitAbove(box: Box | null, size: Size, { head, foot }: { head: number; foot: number }, margin = 40, maxScale = 56): View {
  const view = fit(box, { w: size.w, h: Math.max(120, size.h - foot - head) }, margin, maxScale);
  return { ...view, cy: view.cy - (foot - head) / 2 / view.scale };
}

export function visibleBox(view: View, size: Size): Box {
  const a = toPaper(view, size, { x: 0, y: size.h });
  const b = toPaper(view, size, { x: size.w, y: 0 });
  return { minX: a.x, minY: a.y, maxX: b.x, maxY: b.y };
}

export function union(boxes: Array<Box | null>): Box | null {
  return boxes.reduce<Box | null>((all, b) => {
    if (!b) return all;
    if (!all) return b;
    return { minX: Math.min(all.minX, b.minX), minY: Math.min(all.minY, b.minY), maxX: Math.max(all.maxX, b.maxX), maxY: Math.max(all.maxY, b.maxY) };
  }, null);
}
