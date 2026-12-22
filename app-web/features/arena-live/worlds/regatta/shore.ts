import { seededRng, type Rng } from "@/lib/domain/utme/random";
import { fade, glow, makeCanvas } from "../../stage/paint";
import type { Ctx, Palette } from "../../stage/types";

/** The river's banks, painted once into long strips that slide past at their own speeds. */

export interface Strip {
  canvas: HTMLCanvasElement;
  /** Lamps and windows, which come up as the sun goes down. */
  lamps?: HTMLCanvasElement;
  /** Places along it where nothing stands, so the land can end there. */
  gaps?: number[];
  w: number;
  h: number;
}

function palm(ctx: Ctx, x: number, base: number, tall: number, lean: number, colour: string): void {
  const [tx, ty] = [x + lean * tall * 0.5, base - tall];
  ctx.strokeStyle = colour;
  ctx.lineCap = "round";
  ctx.lineWidth = Math.max(1.4, tall * 0.045);
  ctx.beginPath();
  ctx.moveTo(x, base);
  ctx.quadraticCurveTo(x + lean * tall * 0.08, base - tall * 0.6, tx, ty);
  ctx.stroke();
  ctx.lineWidth = Math.max(1, tall * 0.028);
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI * (0.02 + i * 0.12);
    const len = tall * (0.36 + (i % 3) * 0.05);
    const [ex, ey] = [tx + Math.cos(a) * len, ty + Math.sin(a) * len * 0.45 + len * 0.42];
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.quadraticCurveTo(tx + Math.cos(a) * len * 0.6, ty + Math.sin(a) * len * 0.75, ex, ey);
    ctx.stroke();
    for (let k = 0.35; k < 1; k += 0.16) {
      const [px, py] = [tx + (ex - tx) * k, ty + (ey - ty) * k * k - len * 0.16 * (1 - k)];
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + 1, py + tall * 0.09 * (1.2 - k));
      ctx.stroke();
    }
  }
}

function mangrove(ctx: Ctx, x: number, base: number, size: number, rng: Rng): void {
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.ellipse(x + (rng() - 0.5) * size * 1.5, base - size * (0.35 + rng() * 0.45), size * (0.3 + rng() * 0.3), size * (0.22 + rng() * 0.2), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillRect(x - size, base - size * 0.35, size * 2, size * 0.35);
}

/** The far side of the delta: low forest with palms standing out of it. */
export function farShore(w: number, h: number, scale: number, pal: Palette): Strip {
  const { canvas, ctx } = makeCanvas(w, h, scale);
  const rng = seededRng("river:far");
  ctx.fillStyle = pal.far!;
  for (let x = 0; x < w; x += h * 0.45) mangrove(ctx, x, h, h * (0.3 + rng() * 0.28), rng);
  for (let x = h; x < w - h; x += h * (0.5 + rng() * 1.5)) palm(ctx, x, h, h * (0.55 + rng() * 0.38), (rng() - 0.5) * 0.7, pal.far!);
  return { canvas, w, h };
}

function person(ctx: Ctx, x: number, base: number, s: number, cheer: boolean): void {
  ctx.beginPath();
  ctx.arc(x, base - s * 1.55, s * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - s * 0.24, base - s * 1.25);
  ctx.lineTo(x + s * 0.24, base - s * 1.25);
  ctx.lineTo(x + s * 0.32, base);
  ctx.lineTo(x - s * 0.32, base);
  ctx.fill();
  if (!cheer) return;
  ctx.lineWidth = s * 0.13;
  ctx.beginPath();
  ctx.moveTo(x - s * 0.2, base - s * 1.15);
  ctx.lineTo(x - s * 0.5, base - s * 1.95);
  ctx.moveTo(x + s * 0.2, base - s * 1.15);
  ctx.lineTo(x + s * 0.48, base - s * 2);
  ctx.stroke();
}

function stiltHouse(ctx: Ctx, lamps: Ctx, x: number, base: number, s: number, rng: Rng, pal: Palette): void {
  const wide = s * (1.5 + rng() * 0.7);
  const floor = base - s * 0.62;
  ctx.fillStyle = ctx.strokeStyle = pal.near!;
  ctx.lineWidth = s * 0.06;
  for (let i = 0; i <= 4; i++) {
    const px = x + (wide * i) / 4;
    ctx.beginPath();
    ctx.moveTo(px, floor);
    ctx.lineTo(px + (i % 2 ? 2 : -2), base + s * 0.16);
    ctx.stroke();
  }
  ctx.fillRect(x - s * 0.18, floor - s * 0.07, wide + s * 0.36, s * 0.1);
  ctx.fillRect(x, floor - s * 0.72, wide, s * 0.72);
  ctx.beginPath();
  ctx.moveTo(x - s * 0.26, floor - s * 0.66);
  ctx.quadraticCurveTo(x + wide * 0.3, floor - s * 1.12, x + wide * 0.5, floor - s * 1.55);
  ctx.quadraticCurveTo(x + wide * 0.7, floor - s * 1.12, x + wide + s * 0.26, floor - s * 0.66);
  ctx.fill();
  for (const k of [0.2, 0.62]) {
    lamps.fillStyle = pal.lamp!;
    lamps.fillRect(x + wide * k, floor - s * 0.5, s * 0.24, s * 0.28);
    glow(lamps, x + wide * k + s * 0.12, floor - s * 0.36, s * 0.7, pal.lamp!, 0.5);
    lamps.fillStyle = fade(pal.lamp!, 0.25);
    lamps.fillRect(x + wide * k, base + s * 0.08, s * 0.22, s * 0.5);
  }
}

function bunting(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, s: number, pal: Palette): void {
  const dip = s * 0.5;
  ctx.strokeStyle = pal.near!;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + dip * 2, x1, y1);
  ctx.stroke();
  const flags = Math.max(4, Math.round((x1 - x0) / (s * 0.32)));
  for (let i = 1; i < flags; i++) {
    const k = i / flags;
    const y = (1 - k) ** 2 * y0 + 2 * k * (1 - k) * ((y0 + y1) / 2 + dip * 2) + k * k * y1;
    const x = x0 + (x1 - x0) * k;
    ctx.fillStyle = pal[`t${i % 4}`]!;
    ctx.beginPath();
    ctx.moveTo(x - s * 0.09, y);
    ctx.lineTo(x + s * 0.09, y);
    ctx.lineTo(x, y + s * 0.24);
    ctx.fill();
  }
}

/** The near side: a town on stilts that has come out to watch, with flags up and lamps to light. */
export function nearShore(w: number, h: number, scale: number, pal: Palette): Strip {
  const { canvas, ctx } = makeCanvas(w, h, scale);
  const lit = makeCanvas(w, h, scale);
  const rng = seededRng("river:near");
  const base = h * 0.8;
  const s = h * 0.27;
  ctx.fillStyle = pal.near!;
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w; x += 30) ctx.lineTo(x, base - Math.sin(x * 0.011) * h * 0.03 - rng() * 3);
  ctx.lineTo(w, h);
  ctx.fill();
  const gaps: number[] = [];
  for (let x = s; x < w - s * 3; ) {
    gaps.push(x - s * 0.3);
    const what = rng();
    if (what < 0.4) {
      const homes = 1 + Math.floor(rng() * 3);
      for (let i = 0; i < homes; i++) {
        stiltHouse(ctx, lit.ctx, x, base, s * (0.85 + rng() * 0.3), rng, pal);
        x += s * 2.5;
      }
    } else if (what < 0.72) {
      const crowd = 9 + Math.floor(rng() * 12);
      ctx.fillStyle = ctx.strokeStyle = pal.near!;
      const from = x;
      for (let i = 0; i < crowd; i++, x += s * 0.26) person(ctx, x, base - s * 0.02 + rng() * 2, s * (0.3 + rng() * 0.1), rng() > 0.45);
      for (const px of [from - s * 0.2, x]) {
        ctx.fillStyle = pal.near!;
        ctx.fillRect(px, base - s * 1.5, s * 0.06, s * 1.5);
      }
      bunting(ctx, from - s * 0.18, base - s * 1.46, x, base - s * 1.46, s, pal);
      x += s * 0.6;
    } else {
      ctx.fillStyle = pal.near!;
      mangrove(ctx, x + s * 0.6, base + 3, s * 0.62, rng);
      palm(ctx, x + s * 0.5, base, s * (1.7 + rng() * 0.9), (rng() - 0.5) * 0.9, pal.near!);
      if (rng() > 0.4) palm(ctx, x + s * 1, base, s * (1.4 + rng() * 0.7), 0.4 + rng() * 0.3, pal.near!);
      x += s * 2.3;
    }
  }
  return { canvas, lamps: lit.canvas, gaps, w, h };
}

/** Reeds right in front of us, out of the light. */
export function reeds(w: number, h: number, scale: number, pal: Palette): Strip {
  const { canvas, ctx } = makeCanvas(w, h, scale);
  const rng = seededRng("river:reeds");
  ctx.strokeStyle = ctx.fillStyle = pal.reed!;
  ctx.lineCap = "round";
  for (let clump = 0; clump < w / 420; clump++) {
    const cx = clump * 420 + rng() * 240 + 40;
    for (let i = 0; i < 26; i++) {
      const x = cx + (rng() - 0.5) * 170;
      const tall = h * (0.35 + rng() * 0.6);
      const lean = (rng() - 0.35) * 40;
      ctx.lineWidth = 1.6 + rng() * 2.2;
      ctx.beginPath();
      ctx.moveTo(x, h);
      ctx.quadraticCurveTo(x, h - tall * 0.6, x + lean, h - tall);
      ctx.stroke();
      if (rng() > 0.72) {
        ctx.beginPath();
        ctx.ellipse(x + lean, h - tall, 3.4, 12, lean * 0.012, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  return { canvas, w, h };
}
