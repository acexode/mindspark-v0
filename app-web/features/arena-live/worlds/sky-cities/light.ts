import { clamp, fade, glow, makeCanvas, mix, noise2 } from "../../stage/paint";
import type { Ctx, Palette } from "../../stage/types";
import { FIRE } from "./timeline";

export interface Point {
  x: number;
  y: number;
}

/** A shield round a city, in the city's own units. */
export const BUBBLE = { y: -42, rx: 190, ry: 180 };

/** Where a line towards a shield's middle meets its edge. */
export function edgeOf(from: Point, city: Point, s: number): Point {
  const [cx, cy] = [city.x, city.y + BUBBLE.y * s];
  const [dx, dy] = [from.x - cx, from.y - cy];
  const k = 1 / Math.hypot(dx / (BUBBLE.rx * s), dy / (BUBBLE.ry * s));
  return { x: cx + dx * k, y: cy + dy * k };
}

/** The shield as a picture: a shell of six-sided cells, brightest at its rim. */
export function shieldSprite(s: number, scale: number, pal: Palette): HTMLCanvasElement {
  const [w, h] = [BUBBLE.rx * 2 + 24, BUBBLE.ry * 2 + 24];
  const { canvas, ctx } = makeCanvas(w, h, Math.max(0.2, s * scale));
  ctx.translate(w / 2, h / 2);
  ctx.scale(1, BUBBLE.ry / BUBBLE.rx);
  const r = BUBBLE.rx;
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.clip();
  const g = ctx.createRadialGradient(0, 0, r * 0.45, 0, 0, r);
  g.addColorStop(0, fade(pal.shield!, 0));
  g.addColorStop(0.7, fade(pal.shield!, 0.07));
  g.addColorStop(0.94, fade(pal.shield!, 0.3));
  g.addColorStop(1, fade(pal.shield!, 0.62));
  ctx.fillStyle = g;
  ctx.fillRect(-r, -r, r * 2, r * 2);
  // Cells drawn on a ball: flat in the middle, bunched and bright towards the rim.
  const cell = 24;
  const onBall = (x: number, y: number): [number, number] => {
    const d = Math.min(Math.PI / 2, Math.hypot(x, y) / (r * 0.86));
    const k = (Math.sin(d) * r) / Math.max(1, Math.hypot(x, y));
    return [x * k, y * k];
  };
  ctx.lineWidth = 1.2;
  for (let row = -8; row <= 8; row++) {
    for (let col = -7; col <= 7; col++) {
      const [x, y] = [(col + (row % 2 ? 0.5 : 0)) * cell * Math.sqrt(3), row * cell * 1.5];
      const d = Math.hypot(x, y) / (r * 0.86 * (Math.PI / 2));
      if (d > 1) continue;
      const lit = 0.05 + d ** 3 * 0.5 + (noise2(row + 20, col) > 0.86 ? 0.1 : 0);
      ctx.strokeStyle = fade(pal.shield!, lit);
      ctx.fillStyle = fade(pal.shield!, noise2(row, col + 9) > 0.8 ? 0.09 : 0.015);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
        ctx.lineTo(...onBall(x + Math.cos(a) * cell, y + Math.sin(a) * cell));
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
  ctx.strokeStyle = fade(mix(pal.shield!, pal.spark!, 0.45), 0.95);
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  return canvas;
}

export function drawShield(ctx: Ctx, sprite: HTMLCanvasElement, city: Point, s: number, up: number, strength: number, flash: number): void {
  if (up <= 0.01) return;
  const [w, h] = [(BUBBLE.rx * 2 + 24) * s, (BUBBLE.ry * 2 + 24) * s];
  const grow = 0.86 + 0.14 * up + flash * 0.015;
  // It rises out of the deck like water filling a glass, bottom to top.
  const top = city.y + BUBBLE.y * s - (h / 2) * grow;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = up * (0.42 + 0.48 * strength);
  ctx.beginPath();
  ctx.rect(city.x - w, top + h * grow * (1 - clamp(up * 1.15)), w * 2, h * grow);
  ctx.clip();
  ctx.drawImage(sprite, city.x - (w * grow) / 2, top, w * grow, h * grow);
  if (flash > 0) {
    ctx.globalAlpha = flash * 0.8;
    ctx.drawImage(sprite, city.x - (w * grow) / 2, top, w * grow, h * grow);
  }
  ctx.restore();
}

export interface BeamLook {
  from: Point;
  to: Point;
  /** Where it meets the shield, if there is one up. */
  edge: Point | null;
  colour: string;
  /** 0 to 1 against a whole crew's. */
  power: number;
  /** The share of it that gets past the shield. */
  past: number;
  /** Through the city's turn, 0 to 1. */
  k: number;
  t: number;
}

function ray(ctx: Ctx, a: Point, b: Point, colour: string, core: string, wide: number, alpha: number): void {
  if (wide < 0.2 || alpha <= 0) return;
  ctx.lineCap = "round";
  for (const [w, k, c] of [[10, 0.05, colour], [6.4, 0.07, colour], [4, 0.13, colour], [2.6, 0.24, colour], [1.5, 0.7, colour], [0.7, 1, core]] as const) {
    ctx.strokeStyle = fade(c, alpha * k);
    ctx.lineWidth = wide * w;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
}

const along = (a: Point, b: Point, k: number): Point => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });

/** The top of the mast while its city fires: light drawn in, then held as it pours out. */
export function drawMast(ctx: Ctx, at: Point, colour: string, power: number, k: number, unit: number, pal: Palette): void {
  const gather = clamp(k / FIRE.leave);
  const fading = 1 - clamp((k - FIRE.end) / (1 - FIRE.end));
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  glow(ctx, at.x, at.y, unit * (16 + 44 * gather * (0.4 + power)), colour, gather * fading);
  glow(ctx, at.x, at.y, unit * 15 * gather, pal.spark!, gather * fading);
  for (let i = 0; i < 12 && k < FIRE.leave; i++) {
    const [a, far] = [noise2(i, 1) * Math.PI * 2, (1 - ((gather * 1.6 + noise2(i, 2)) % 1)) * 52 * unit];
    ctx.fillStyle = fade(colour, 0.9);
    ctx.fillRect(at.x + Math.cos(a) * far, at.y + Math.sin(a) * far, 2 * unit, 2 * unit);
  }
  ctx.restore();
}

/** One beam at one moment: it crosses the sky, and breaks on a shield or gets in. */
export function drawBeam(ctx: Ctx, b: BeamLook, unit: number, pal: Palette): void {
  const { k, t } = b;
  const wide = unit * (1.7 + b.power * 4.6) * (1 + 0.14 * Math.sin(t * 46));
  const fading = 1 - clamp((k - FIRE.end) / (1 - FIRE.end));
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  if (k >= FIRE.leave) {
    const reach = clamp((k - FIRE.leave) / (FIRE.land - FIRE.leave));
    ray(ctx, b.from, along(b.from, b.edge ?? b.to, reach), b.colour, pal.spark!, wide, fading);
    if (reach >= 1) {
      if (b.edge) splash(ctx, b, unit, fading, pal);
      if (b.edge && b.past > 0) ray(ctx, b.edge, b.to, b.colour, pal.spark!, wide * (0.25 + b.past * 0.75), fading);
      if (b.past > 0) {
        glow(ctx, b.to.x, b.to.y, unit * (56 + b.power * 60) * b.past * fading, b.colour, 0.9);
        glow(ctx, b.to.x, b.to.y, unit * 28 * b.past, pal.spark!, fading);
      }
    }
  }
  ctx.restore();
}

/** Light breaking on a shield and running off round it. */
function splash(ctx: Ctx, b: BeamLook, unit: number, alpha: number, pal: Palette): void {
  const { x, y } = b.edge!;
  const out = Math.atan2(b.from.y - y, b.from.x - x);
  glow(ctx, x, y, unit * (30 + 34 * b.power), pal.shield!, alpha);
  glow(ctx, x, y, unit * 14, pal.spark!, alpha);
  ctx.lineCap = "round";
  for (let i = 0; i < 16; i++) {
    const age = (b.t * 2.6 + noise2(i, 4)) % 1;
    const a = out + (noise2(i, 5) - 0.5) * 2.7;
    const far = unit * (8 + age * (38 + 46 * b.power * noise2(i, 6)));
    ctx.strokeStyle = fade(i % 3 ? pal.shield! : b.colour, alpha * (1 - age));
    ctx.lineWidth = 1.8 * unit;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * far * 0.7, y + Math.sin(a) * far * 0.7);
    ctx.lineTo(x + Math.cos(a) * far, y + Math.sin(a) * far);
    ctx.stroke();
  }
}

/** Taken light on its way home: warm motes flowing in a stream from one place to another. */
export function drawStream(ctx: Ctx, from: Point, to: Point, k: number, amount: number, unit: number, pal: Palette): void {
  if (k <= 0 || k >= 1) return;
  const n = Math.round(10 + amount * 26);
  const [nx, ny] = [to.y - from.y, from.x - to.x];
  const len = Math.hypot(nx, ny) || 1;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < n; i++) {
    const at = k * 1.5 - (i / n) * 0.5;
    if (at <= 0 || at >= 1) continue;
    const sway = (Math.sin(at * 7 + i) * 7 + (noise2(i, 9) - 0.5) * 20) * unit * Math.sin(at * Math.PI);
    const p = along(from, to, at * at * (3 - 2 * at));
    const [x, y] = [p.x + (nx / len) * sway, p.y + (ny / len) * sway];
    const size = unit * (1.6 + noise2(i, 10) * 2.6);
    glow(ctx, x, y, size * 3.4, pal.window!, 0.6);
    ctx.fillStyle = pal.spark!;
    ctx.fillRect(x - size / 2, y - size / 2, size, size);
  }
  ctx.restore();
}
