import type { Vec } from "@/lib/domain/board/types";
import type { Palette } from "./palette";
import type { Ctx } from "./scene";

/** The ruler and the compasses, drawn where a hand would hold them, so the exact tools still feel like tools. */

/** Laid along a line from `a` to `b` (screen pixels), on the side away from the top of the page. */
export function paintRuler(ctx: Ctx, c: Palette, a: Vec, b: Vec, pxPerCm: number) {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  if (length < 4) return;
  // Numbers run left to right whichever way the line was drawn.
  const [from, to] = b.x < a.x ? [b, a] : [a, b];
  ctx.save();
  ctx.translate(from.x, from.y);
  ctx.rotate(Math.atan2(to.y - from.y, to.x - from.x));
  const over = 22;
  const deep = 38;
  ctx.beginPath();
  ctx.roundRect(-over, 2.5, length + over * 2, deep, 5);
  ctx.fillStyle = c.ruler;
  ctx.fill();
  ctx.strokeStyle = c.rulerEdge;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = ctx.strokeStyle = c.rulerEdge;
  ctx.font = `500 11px ${c.ui}`;
  ctx.textAlign = "center";
  const fine = pxPerCm >= 34 ? 10 : 2;
  ctx.beginPath();
  for (let i = 0; i <= (length / pxPerCm) * fine + 0.001; i += 1) {
    const x = (i / fine) * pxPerCm;
    const whole = i % fine === 0;
    const half = fine === 10 ? i % 5 === 0 : true;
    ctx.moveTo(x, 3);
    ctx.lineTo(x, 3 + (whole ? 11 : half ? 8 : 5));
    if (whole && (pxPerCm >= 24 || (i / fine) % 5 === 0)) ctx.fillText(String(i / fine), x, 27);
  }
  ctx.stroke();
  ctx.restore();
}

/** The compasses standing with the needle at `needle` and the pencil at `pencil` (screen pixels). */
export function paintCompasses(ctx: Ctx, c: Palette, needle: Vec, pencil: Vec) {
  const wide = Math.hypot(pencil.x - needle.x, pencil.y - needle.y);
  // Seen from a little in front: the hinge stands straight up from the middle, lower as the legs open.
  const height = Math.max(74, 178 - wide * 0.24);
  const hinge = { x: (needle.x + pencil.x) / 2, y: (needle.y + pencil.y) / 2 - height };
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // The needle leg.
  leg(ctx, hinge, needle, 7, 3, c.steel, c.steel2);
  ctx.strokeStyle = c.steel2;
  ctx.lineWidth = 1.8;
  line(ctx, along(needle, hinge, 13), needle);

  // The pencil leg: a steel arm holding a short pencil.
  leg(ctx, hinge, along(pencil, hinge, 46), 7, 5, c.steel, c.steel2);
  const top = along(pencil, hinge, 62);
  const shoulder = along(pencil, hinge, 13);
  ctx.strokeStyle = c.rulerEdge;
  ctx.lineWidth = 9.5;
  line(ctx, top, shoulder);
  ctx.strokeStyle = c.brass;
  ctx.lineWidth = 7.5;
  line(ctx, top, shoulder);
  tip(ctx, shoulder, pencil, 4.6, c.steel);
  ctx.strokeStyle = c.pencil;
  ctx.lineWidth = 2.2;
  line(ctx, along(pencil, hinge, 4), pencil);
  ctx.strokeStyle = c.steel2;
  ctx.lineWidth = 11;
  line(ctx, along(pencil, hinge, 44), along(pencil, hinge, 40));

  // The hinge and the handle.
  ctx.strokeStyle = c.steel2;
  ctx.lineWidth = 7;
  line(ctx, hinge, { x: hinge.x, y: hinge.y - 24 });
  ctx.strokeStyle = c.steel;
  ctx.lineWidth = 4;
  line(ctx, hinge, { x: hinge.x, y: hinge.y - 24 });
  ctx.beginPath();
  ctx.arc(hinge.x, hinge.y, 9.5, 0, Math.PI * 2);
  ctx.fillStyle = c.brass;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = c.rulerEdge;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(hinge.x, hinge.y, 2.6, 0, Math.PI * 2);
  ctx.fillStyle = c.rulerEdge;
  ctx.fill();
  ctx.restore();
}

function along(from: Vec, to: Vec, px: number): Vec {
  const d = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  return { x: from.x + ((to.x - from.x) * px) / d, y: from.y + ((to.y - from.y) * px) / d };
}

function line(ctx: Ctx, a: Vec, b: Vec) {
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
}

function leg(ctx: Ctx, a: Vec, b: Vec, wa: number, wb: number, fill: string, edge: string) {
  const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const nx = -(b.y - a.y) / d;
  const ny = (b.x - a.x) / d;
  ctx.beginPath();
  ctx.moveTo(a.x + (nx * wa) / 2, a.y + (ny * wa) / 2);
  ctx.lineTo(b.x + (nx * wb) / 2, b.y + (ny * wb) / 2);
  ctx.lineTo(b.x - (nx * wb) / 2, b.y - (ny * wb) / 2);
  ctx.lineTo(a.x - (nx * wa) / 2, a.y - (ny * wa) / 2);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = edge;
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

function tip(ctx: Ctx, base: Vec, end: Vec, half: number, fill: string) {
  const d = Math.hypot(end.x - base.x, end.y - base.y) || 1;
  const nx = (-(end.y - base.y) / d) * half;
  const ny = ((end.x - base.x) / d) * half;
  ctx.beginPath();
  ctx.moveTo(base.x + nx, base.y + ny);
  ctx.lineTo(end.x, end.y);
  ctx.lineTo(base.x - nx, base.y - ny);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}
