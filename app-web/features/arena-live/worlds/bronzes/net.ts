import type { Bronze } from "@/lib/domain/arena-live/worlds/bronzes";
import { fade, glow } from "../../stage/paint";
import type { Ctx, Palette } from "../../stage/types";
import { sizeOf, type Relics } from "./relics";

/** The crew's net: bronzes heaped in it, standing out of the top, and heavier the more it holds. Hangs from x, y. */
export function drawNet(ctx: Ctx, pal: Palette, relics: Relics, pieces: Bronze[], x: number, y: number, s: number, t: number): void {
  const shown = pieces.slice(-6);
  const n = shown.length;
  const r = (n ? 25 + n * 2.6 : 11) * s;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(t * 1.1 + x) * 0.05);
  ctx.strokeStyle = fade(pal.foam!, 0.6);
  ctx.lineWidth = Math.max(1, 1.3 * s);
  ctx.beginPath();
  for (const side of [-1, 1]) {
    ctx.moveTo(0, -r * 2.5);
    ctx.lineTo(side * r * 0.86, -r * 0.5);
  }
  ctx.stroke();
  if (n) glow(ctx, 0, -r * 0.3, r * 2.5, pal.bronze2!, 0.3 + n * 0.03);
  shown.forEach((b, i) => {
    const across = n === 1 ? 0 : (i / (n - 1) - 0.5) * 1.3;
    relics.draw(ctx, b.id, across * r, r * (0.66 - (i % 2) * 0.3), sizeOf(b.id) * s * (n > 4 ? 0.54 : n > 2 ? 0.6 : 0.7), "lit", across * 0.34);
  });
  const bag = new Path2D();
  const drop = n ? 1.12 : 1.9;
  bag.moveTo(-r, -r * 0.34);
  bag.bezierCurveTo(-r * 1.12, r * drop, r * 1.12, r * drop, r, -r * 0.34);
  bag.closePath();
  ctx.fillStyle = fade(pal.sea3!, 0.22);
  ctx.fill(bag);
  ctx.save();
  ctx.clip(bag);
  ctx.strokeStyle = fade(pal.foam!, n ? 0.62 : 0.4);
  ctx.lineWidth = Math.max(0.8, 1 * s);
  ctx.beginPath();
  const gap = r * 0.42;
  for (let k = -5; k <= 5; k++) {
    ctx.moveTo(k * gap - r * 1.4, -r * 0.5);
    ctx.quadraticCurveTo(k * gap - r * 0.2, r * 0.2, k * gap + r * 0.5, r * 1.3);
    ctx.moveTo(k * gap + r * 1.4, -r * 0.5);
    ctx.quadraticCurveTo(k * gap + r * 0.2, r * 0.2, k * gap - r * 0.5, r * 1.3);
  }
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = pal.foam!;
  ctx.lineWidth = Math.max(1.2, 1.9 * s);
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.34, r, r * 0.17, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** A number on a small brass tag. */
export function tag(ctx: Ctx, pal: Palette, words: string, x: number, y: number, size: number): void {
  ctx.font = `600 ${size}px Lexend, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const w = ctx.measureText(words).width + size * 1.05;
  const h = size * 1.55;
  ctx.fillStyle = pal.bronze2!;
  ctx.beginPath();
  // Cut at the corners, like a label tied to a find.
  const c = size * 0.36;
  for (const [px, py] of [[-w / 2 + c, -h / 2], [w / 2 - c, -h / 2], [w / 2, -h / 2 + c], [w / 2, h / 2 - c], [w / 2 - c, h / 2], [-w / 2 + c, h / 2], [-w / 2, h / 2 - c], [-w / 2, -h / 2 + c]] as const) ctx.lineTo(x + px, y + py);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = pal.ink!;
  ctx.fillText(words, x, y + size * 0.06);
  ctx.textBaseline = "alphabetic";
}

/** A four-pointed glint. */
export function glint(ctx: Ctx, x: number, y: number, r: number, colour: string, alpha: number): void {
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = fade(colour, alpha);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const d = i % 2 ? r * 0.14 : r * (i % 4 ? 0.66 : 1);
    ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d);
  }
  ctx.fill();
  ctx.restore();
}
