import { seededRng } from "@/lib/domain/utme/random";
import { clamp, fade, glow, makeCanvas, mix } from "../../stage/paint";
import type { Ctx, Frame, Palette } from "../../stage/types";
import { depthY, type Layout } from "./layout";
import { paintReef, type Tone } from "./reef";
import { paintWreck } from "./wreck";

/** The colour of the water itself: moonlit at the top, black where the guardian lies. */
export function waterAt(l: Layout, y: number, pal: Palette): string {
  const k = clamp((y - l.surface) / (l.floor - l.surface));
  const stops = [pal.sea1!, pal.sea2!, pal.sea3!, mix(pal.sea3!, pal.sea4!, 0.6), pal.sea4!];
  const at = [0, 0.14, 0.42, 0.7, 1];
  const i = Math.min(3, Math.max(0, at.findIndex((v) => v > k) - 1));
  return k >= 1 ? pal.sea4! : mix(stops[i]!, stops[i + 1]!, (k - at[i]!) / (at[i + 1]! - at[i]!));
}

export interface Backdrop {
  /** Everything as it looks with no lamp on it. */
  dark: HTMLCanvasElement;
  /** The same place in full lamplight. Only ever seen through a beam. */
  lit: HTMLCanvasElement;
  k: number;
}

export function moonAt(f: Frame, l: Layout): { x: number; y: number; r: number } {
  const sky = l.surface - f.focus.y;
  // Always between two boats, never behind one.
  const n = l.lanes.length;
  const gap = l.camera === "deck" ? 1 : n - 1;
  const x = l.left + l.laneW * gap - (l.camera === "deck" ? 0 : l.u * 0.13);
  return l.camera === "deck" ? { x, y: l.surface - sky * 0.52, r: clamp(sky * 0.24, 26, 76) } : { x, y: l.surface - sky * 0.4, r: clamp(sky * 0.19, 14, 34) };
}

function sky(ctx: Ctx, f: Frame, l: Layout, pal: Palette): void {
  const g = ctx.createLinearGradient(0, 0, 0, l.surface);
  g.addColorStop(0, pal.night1!);
  g.addColorStop(0.55, pal.night2!);
  g.addColorStop(1, pal.night3!);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, f.w, l.surface + 2);
  const rng = seededRng("bz:stars");
  for (let i = 0; i < 130; i++) {
    const [x, y] = [rng() * f.w, rng() ** 1.4 * l.surface * 0.85];
    ctx.fillStyle = fade(pal.moon!, 0.2 + rng() * 0.65);
    const r = rng() > 0.93 ? 1.5 : 0.8;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const m = moonAt(f, l);
  glow(ctx, m.x, m.y, m.r * 7, pal.moon!, 0.42);
  ctx.fillStyle = pal.moon!;
  ctx.beginPath();
  ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.clip();
  // Her seas, soft-edged.
  for (const [x, y, r] of [[-0.38, -0.25, 0.62], [0.28, 0.12, 0.5], [-0.1, 0.6, 0.55], [0.3, -0.6, 0.34]] as const) glow(ctx, m.x + x * m.r, m.y + y * m.r, r * m.r, pal.night3!, 0.42);
  ctx.restore();
  coast(ctx, f, l, pal);
}

/** The shore they came from: low land with a town's lamps along it. */
function coast(ctx: Ctx, f: Frame, l: Layout, pal: Palette): void {
  const rng = seededRng("bz:coast");
  const tall = clamp((l.surface - f.focus.y) * 0.13, 8, 34);
  ctx.fillStyle = mix(pal.night2!, pal.night1!, 0.45);
  ctx.beginPath();
  ctx.moveTo(0, l.surface);
  for (let x = 0; x <= f.w; x += 14) {
    const land = Math.max(0, Math.cos((x / f.w) * Math.PI * 1.25) * 0.8 + 0.16 + Math.sin(x * 0.021) * 0.14);
    ctx.lineTo(x, l.surface - land * tall - (land > 0.05 ? rng() * tall * 0.16 : 0));
  }
  ctx.lineTo(f.w, l.surface);
  ctx.fill();
  for (let i = 0; i < 26; i++) {
    const x = rng() ** 1.3 * f.w * 0.44;
    glow(ctx, x, l.surface - rng() * tall * 0.4 - 2, 5, pal.coral2!, 0.9);
  }
}

function bed(ctx: Ctx, f: Frame, l: Layout, tone: Tone, pal: Palette): void {
  const rng = seededRng("bz:bed");
  const y0 = l.floor + l.step * 0.06;
  ctx.fillStyle = tone(pal.sand!, y0);
  ctx.beginPath();
  ctx.moveTo(-2, f.h + 2);
  for (let x = -20; x <= f.w + 40; x += 22) ctx.lineTo(x, y0 + Math.sin(x * 0.009) * l.step * 0.1 + rng() * 4);
  ctx.lineTo(f.w + 40, f.h + 2);
  ctx.fill();
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 40; i++) {
    const [x, y] = [rng() * f.w, y0 + 8 + rng() * (f.h - y0)];
    ctx.strokeStyle = tone(rng() > 0.5 ? pal.rock! : pal.rock2!, y);
    ctx.beginPath();
    ctx.moveTo(x - 24, y);
    ctx.quadraticCurveTo(x, y - 5, x + 24, y);
    ctx.stroke();
  }
}

/** Paints the sea twice: in the dark, and as lamps would show it. */
export function paintBackdrop(f: Frame, l: Layout, pal: Palette): Backdrop {
  const k = Math.min(1, f.scale);
  const dark = makeCanvas(f.w, f.h, k);
  const lit = makeCanvas(f.w, f.h, k);
  sky(dark.ctx, f, l, pal);
  const sea = dark.ctx.createLinearGradient(0, l.surface, 0, l.floor);
  for (let i = 0; i <= 10; i++) sea.addColorStop(i / 10, waterAt(l, l.surface + ((l.floor - l.surface) * i) / 10, pal));
  dark.ctx.fillStyle = sea;
  dark.ctx.fillRect(0, l.surface, f.w, f.h - l.surface);
  const sunk = (y: number) => clamp((y - l.surface) / (l.floor - l.surface));
  const dim: Tone = (c, y) => mix(mix(c, waterAt(l, y, pal), 0.72), pal.sea4!, 0.42 + sunk(y) * 0.4);
  const bright: Tone = (c) => c;
  // A breath of light behind the ship, so that she reads as a shape.
  glow(dark.ctx, l.left + (l.right - l.left) * 0.5, depthY(l, 4.1), Math.min(f.w * 0.6, l.step * 5), pal.sea2!, 0.34);
  lit.ctx.fillStyle = mix(pal.sea2!, pal.lamp!, 0.1);
  lit.ctx.fillRect(0, l.surface, f.w, f.h);
  const far: Tone = (c, y) => mix(mix(c, waterAt(l, y, pal), 0.93), pal.sea4!, 0.34);
  paintWreck(dark.ctx, l, far, pal);
  paintWreck(lit.ctx, l, (c) => mix(c, pal.sea3!, 0.4), pal);
  for (const [ctx, tone] of [[dark.ctx, dim], [lit.ctx, bright]] as const) {
    bed(ctx, f, l, tone, pal);
    paintReef(ctx, l, f.h, tone, pal, tone === bright ? () => fade(pal.lamp!, 0.7) : (y) => fade(pal.sea1!, 0.62 * (1 - sunk(y)) ** 1.6 + 0.05));
  }
  return { dark: dark.canvas, lit: lit.canvas, k };
}
