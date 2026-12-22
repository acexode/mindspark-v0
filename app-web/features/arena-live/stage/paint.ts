import { fade, glow, makeCanvas } from "@/features/arena/scene/builder";
import type { Palette } from "./types";

/** Drawing helpers every live world shares. Colours are always six-digit hex, read from tokens. */
export { fade, glow, makeCanvas };

/** The four team colours, the same in every world. */
const SHARED = { t0: "--lv-t1", t1: "--lv-t2", t2: "--lv-t3", t3: "--lv-t4", ink: "--lv-ink", paper: "--lv-paper", skin1: "--lv-skin-1", skin2: "--lv-skin-2", skin3: "--lv-skin-3" };

export function readTokens(el: Element, tokens: Record<string, string>): Palette {
  const style = getComputedStyle(el);
  return Object.fromEntries(Object.entries({ ...SHARED, ...tokens }).map(([k, token]) => [k, style.getPropertyValue(token).trim()]));
}

export function teamColour(p: Palette, team: number): string {
  return p[`t${team % 4}`]!;
}

/** One hex colour on its way to another; k from 0 to 1. */
export function mix(a: string, b: string, k: number): string {
  const [x, y] = [parseInt(a.slice(1), 16), parseInt(b.slice(1), 16)];
  const t = Math.max(0, Math.min(1, k));
  const part = (shift: number) => Math.round(((x >> shift) & 255) * (1 - t) + ((y >> shift) & 255) * t);
  return `#${((1 << 24) | (part(16) << 16) | (part(8) << 8) | part(0)).toString(16).slice(1)}`;
}

export function clamp(v: number, lo = 0, hi = 1): number {
  return Math.max(lo, Math.min(hi, v));
}

/** Eases `from` towards `to`; the same speed at any frame rate. */
export function ease(from: number, to: number, dt: number, perSecond: number): number {
  return from + (to - from) * (1 - Math.exp(-dt * perSecond));
}

/** A steady pseudo-random number from any two numbers, for scenery that must look the same every frame. */
export function noise2(a: number, b: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
