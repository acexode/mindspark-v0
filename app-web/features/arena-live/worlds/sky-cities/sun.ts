import { clamp, fade, glow, mix, noise2 } from "../../stage/paint";
import type { Ctx, Palette } from "../../stage/types";

export const SUN_R = 46;

export interface SunLook {
  x: number;
  y: number;
  /** Its size when it was well. */
  r: number;
  /** 0 at the start of the game, 1 when it goes out. */
  age: number;
  /** How far the moon is from its middle, in sun widths; nought is an eclipse. */
  moon: number;
  dark: number;
  t: number;
}

/** The small sun they all share: gold and busy at first, then red, patched and shrinking, and at last an ember. */
export function drawSun(ctx: Ctx, look: SunLook, pal: Palette): void {
  const { x, y, age, dark, t } = look;
  const flicker = 1 - age * 0.12 * (0.5 + 0.5 * Math.sin(t * 7.3) * Math.sin(t * 3.1));
  const r = look.r * (1 - age * 0.24);
  const heat = mix(pal.sun!, age < 0.5 ? pal.sun2! : pal.ember!, age < 0.5 ? age * 1.2 : 0.4 + age * 0.5);
  const life = clamp(1.06 - age ** 3) * flicker;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  glow(ctx, x, y, r * 6.2, mix(pal.sun2!, pal.ember!, age), 0.3 * life);
  glow(ctx, x, y, r * 2.8, heat, 0.75 * life);
  corona(ctx, x, y, r * (1 + dark * 0.12), heat, life * (0.35 + dark * 0.65), 1 + dark * 0.7, t);
  ctx.restore();
  flares(ctx, x, y, r, mix(mix(pal.sun!, pal.sun2!, 0.6), pal.ember!, age * 0.8), life, t);

  const g = ctx.createRadialGradient(x - r * 0.25, y - r * 0.3, r * 0.1, x, y, r);
  g.addColorStop(0, mix(pal.spark!, heat, 0.25 + age * 0.6));
  g.addColorStop(0.55, heat);
  g.addColorStop(1, mix(mix(pal.sun2!, pal.ember!, age), pal.space1!, clamp(age * 0.62)));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  patches(ctx, x, y, r, age, t, pal);
  moon(ctx, look, r, pal);
}

/** Threads of light standing off its edge; in an eclipse they are all that is left. */
function corona(ctx: Ctx, x: number, y: number, r: number, colour: string, alpha: number, reach: number, t: number): void {
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2 + t * 0.02;
    const long = r * (0.25 + reach) + r * reach * (0.75 * noise2(i, 7) + 0.18 * Math.sin(t * 0.9 + i * 2.1));
    const wide = 0.035 + noise2(i, 8) * 0.03;
    ctx.fillStyle = fade(colour, alpha * (0.12 + noise2(i, 9) * 0.22));
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a - wide) * r * 0.97, y + Math.sin(a - wide) * r * 0.97);
    ctx.lineTo(x + Math.cos(a) * long, y + Math.sin(a) * long);
    ctx.lineTo(x + Math.cos(a + wide) * r * 0.97, y + Math.sin(a + wide) * r * 0.97);
    ctx.fill();
  }
}

/** Loops of fire that rise and fall back. */
function flares(ctx: Ctx, x: number, y: number, r: number, colour: string, alpha: number, t: number): void {
  ctx.lineCap = "round";
  for (let i = 0; i < 5; i++) {
    const beat = (t * (0.07 + i * 0.013) + i * 0.37) % 1;
    const up = Math.sin(beat * Math.PI);
    const a = i * 1.31 + Math.floor(t * (0.07 + i * 0.013) + i * 0.37) * 2.2;
    const half = 0.2 + noise2(i, 3) * 0.24;
    const peak = r * (1 + up * (0.3 + noise2(i, 4) * 0.4));
    const lean = (noise2(i, 6) - 0.5) * 0.5;
    for (const [width, k] of [[r * 0.11, 0.22], [r * 0.035, 0.85]] as const) {
      ctx.strokeStyle = fade(colour, alpha * k * up);
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a - half) * r * 0.97, y + Math.sin(a - half) * r * 0.97);
      ctx.bezierCurveTo(x + Math.cos(a - half * 0.9 + lean) * peak * 1.12, y + Math.sin(a - half * 0.9 + lean) * peak * 1.12, x + Math.cos(a + half * 0.8 + lean) * peak * 1.05, y + Math.sin(a + half * 0.8 + lean) * peak * 1.05, x + Math.cos(a + half) * r * 0.97, y + Math.sin(a + half) * r * 0.97);
      ctx.stroke();
    }
  }
}

/** Cold places that spread as it fails, turning slowly with it. */
function patches(ctx: Ctx, x: number, y: number, r: number, age: number, t: number, pal: Palette): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  const count = 7 + Math.round(age * 12);
  for (let i = 0; i < count; i++) {
    const turn = (noise2(i, 1) * 2 + t * 0.012) % 2;
    const [px, py] = [Math.cos(turn * Math.PI) * r * 0.92, (noise2(i, 2) - 0.5) * 1.5 * r];
    if (turn > 1) continue;
    const size = r * (0.07 + noise2(i, 5) * 0.12 + age * 0.17);
    const squash = Math.max(0.2, Math.sqrt(Math.max(0, 1 - (px / r) ** 2)));
    for (const [k, alpha] of [[1.5, 0.28], [1, 0.62]] as const) {
      ctx.fillStyle = fade(mix(pal.ember!, pal.space1!, 0.35 + age * 0.4), alpha * (0.55 + age * 0.45));
      ctx.beginPath();
      ctx.ellipse(x + px, y + py, size * squash * k, size * 0.72 * k, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function moon(ctx: Ctx, look: SunLook, sunR: number, pal: Palette): void {
  const { x, y, r, moon: off, dark } = look;
  const size = sunR * 1.07;
  const [mx, my] = [x + off * r * 1.9, y - off * off * r * 0.1 - off * r * 0.3];
  const g = ctx.createRadialGradient(mx - Math.sign(off || 1) * size * 0.6, my + size * 0.2, size * 0.15, mx, my, size);
  g.addColorStop(0, mix(pal.hull2!, pal.space2!, 0.3 + dark * 0.7));
  g.addColorStop(1, mix(pal.space1!, pal.space2!, 0.35 * (1 - dark)));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(mx, my, size, 0, Math.PI * 2);
  ctx.fill();
  if (dark < 0.9) {
    ctx.fillStyle = fade(pal.space1!, 0.3 * (1 - dark));
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(mx + (noise2(i, 21) - 0.5) * size * 1.2, my + (noise2(i, 22) - 0.5) * size * 1.2, size * (0.08 + noise2(i, 23) * 0.13), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (dark < 0.05) return;
  // The ring, and the one bead of light where the sun gets past.
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.strokeStyle = fade(pal.sun!, dark * 0.9);
  ctx.lineWidth = r * 0.05;
  ctx.beginPath();
  ctx.arc(mx, my, size, 0, Math.PI * 2);
  ctx.stroke();
  const [bx, by] = [mx + Math.cos(-0.85) * size, my + Math.sin(-0.85) * size];
  glow(ctx, bx, by, r * 1.5, pal.sun!, dark * 0.9);
  glow(ctx, bx, by, r * 0.4, pal.spark!, dark);
  ctx.fillStyle = fade(pal.spark!, dark * 0.75);
  ctx.fillRect(bx - r * 1.7, by - 0.7, r * 3.4, 1.4);
  ctx.fillRect(bx - 0.7, by - r * 1.1, 1.4, r * 2.2);
  ctx.restore();
}

/** What they were playing for: a new sun, coming up behind the city that won it. */
export function drawNewSun(ctx: Ctx, x: number, y: number, r: number, k: number, t: number, pal: Palette): void {
  if (k <= 0) return;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  glow(ctx, x, y, r * 5.5 * k, pal.sun2!, 0.5 * k);
  glow(ctx, x, y, r * 2.4 * k, pal.sun!, 0.9 * k);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + t * 0.05;
    const long = r * k * (2.4 + 1.5 * noise2(i, 31) + 0.2 * Math.sin(t * 1.3 + i));
    ctx.fillStyle = fade(pal.sun!, 0.13 * k);
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a - 0.05) * r * k, y + Math.sin(a - 0.05) * r * k);
    ctx.lineTo(x + Math.cos(a) * long, y + Math.sin(a) * long);
    ctx.lineTo(x + Math.cos(a + 0.05) * r * k, y + Math.sin(a + 0.05) * r * k);
    ctx.fill();
  }
  ctx.restore();
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * k);
  g.addColorStop(0, pal.spark!);
  g.addColorStop(0.7, mix(pal.spark!, pal.sun!, 0.6));
  g.addColorStop(1, pal.sun!);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r * k, 0, Math.PI * 2);
  ctx.fill();
}
