import { isPointKind, type GeoObject, type Shape, type Shapes } from "@/lib/domain/board/geometry/types";
import { toScreen } from "@/lib/domain/board/view";
import type { Palette } from "./palette";
import { toPixelSpace, type Ctx, type Scene } from "./scene";

/**
 * Exact objects. Arcs are thin pencil, as construction lines should be; the task's own drawing is ink; what the
 * student draws with the ruler is blue; points sit on top with their letters.
 */
export function paintGeometry(ctx: Ctx, scene: Scene) {
  toPixelSpace(ctx, scene.ratio);
  if (scene.ghost && scene.ghostShapes) {
    ctx.save();
    ctx.globalAlpha = 0.6;
    ctx.setLineDash([2, 6]);
    for (const o of scene.ghost) paintBody(ctx, scene, o, scene.ghostShapes, scene.palette.brand, 2);
    ctx.restore();
    for (const o of scene.ghost) paintPoint(ctx, scene, o, scene.ghostShapes, true);
  }
  for (const o of scene.doc.geo) paintBody(ctx, scene, o, scene.shapes, ...styleOf(o, scene));
  for (const o of scene.doc.geo) paintPoint(ctx, scene, o, scene.shapes);
}

function styleOf(o: GeoObject, { palette: c, glow, picked }: Scene): [string, number] {
  if (glow?.has(o.id)) return [c.good, 3.2];
  if (picked?.has(o.id)) return [c.brand, 3];
  if (o.given) return [c.ink, 2.2];
  return o.k === "arc" ? [c.pencil, 1.5] : [c.blue, 2.2];
}

function paintBody(ctx: Ctx, scene: Scene, o: GeoObject, shapes: Shapes, colour: string, width: number) {
  const s = shapes.get(o.id);
  if (!s || s.k === "point") return;
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.beginPath();
  traceShape(ctx, scene, s);
  ctx.stroke();
}

export function traceShape(ctx: Ctx, { view, size }: Pick<Scene, "view" | "size">, s: Shape) {
  if (s.k === "point") return;
  if (s.k === "circle") {
    const c = toScreen(view, size, s);
    // Screen y runs down, so angles turn the other way.
    if (s.from === undefined || s.to === undefined) ctx.arc(c.x, c.y, s.r * view.scale, 0, Math.PI * 2);
    else ctx.arc(c.x, c.y, s.r * view.scale, -s.from, -s.to, true);
    return;
  }
  // Endless lines are drawn to just past the edges of the window.
  const reach = (size.w + size.h) / view.scale + Math.hypot(s.x - view.cx, s.y - view.cy);
  const from = toScreen(view, size, { x: s.x + s.dx * Math.max(s.min, -reach), y: s.y + s.dy * Math.max(s.min, -reach) });
  const to = toScreen(view, size, { x: s.x + s.dx * Math.min(s.max, reach), y: s.y + s.dy * Math.min(s.max, reach) });
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
}

function paintPoint(ctx: Ctx, scene: Scene, o: GeoObject, shapes: Shapes, ghost = false) {
  const s = shapes.get(o.id);
  if (s?.k !== "point" || !isPointKind(o)) return;
  const { palette: c, view, size } = scene;
  const p = toScreen(view, size, s);
  const colour = ghost ? c.brand : scene.glow?.has(o.id) ? c.good : o.given ? c.ink : c.blue;
  const built = o.k === "meet" || o.k === "mid";
  if (scene.picked?.has(o.id)) ring(ctx, p.x, p.y, 11, c.brand);
  ctx.beginPath();
  ctx.arc(p.x, p.y, ghost ? 3.5 : 4.6, 0, Math.PI * 2);
  ctx.fillStyle = built ? c.sheet : colour;
  ctx.fill();
  ctx.lineWidth = built ? 2.2 : 1.6;
  ctx.strokeStyle = built ? colour : c.sheet;
  ctx.stroke();
  if (!o.label || ghost) return;
  const [lx, ly] = labelPlace(o, s, shapes, scene.doc.geo);
  letter(ctx, c, o.label, p.x + lx * 17, p.y - ly * 17, colour);
}

/** Letters go on the side away from the middle of the drawing, where there is usually room. */
function labelPlace(o: GeoObject, at: { x: number; y: number }, shapes: Shapes, all: readonly GeoObject[]): [number, number] {
  const points = all.filter((other) => other.id !== o.id && isPointKind(other)).flatMap((other) => {
    const s = shapes.get(other.id);
    return s?.k === "point" ? [s] : [];
  });
  if (points.length === 0) return [0.7, 0.7];
  const mx = points.reduce((sum, p) => sum + p.x, 0) / points.length;
  const my = points.reduce((sum, p) => sum + p.y, 0) / points.length;
  const d = Math.hypot(at.x - mx, at.y - my);
  if (d < 0.3) return [0.75, 0.75];
  // A little turn, so a letter does not sit on the line that leads to its point.
  const angle = Math.atan2(at.y - my, at.x - mx) + 0.55;
  return [Math.cos(angle), Math.sin(angle)];
}

export function letter(ctx: Ctx, c: Palette, text: string, x: number, y: number, colour: string, px = 19) {
  ctx.font = `italic ${px}px ${c.maths}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.strokeStyle = c.sheet;
  ctx.lineWidth = 5;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
  ctx.textBaseline = "alphabetic";
}

export function ring(ctx: Ctx, x: number, y: number, r: number, colour: string) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = colour;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.lineWidth = 2;
  ctx.strokeStyle = colour;
  ctx.stroke();
  ctx.restore();
}
