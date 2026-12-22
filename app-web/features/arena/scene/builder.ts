import type { Rng } from "@/lib/domain/utme/random";

/** Colours for the night scenes, read from the --bo-* tokens so the canvas follows the design system. */
const TOKENS = {
  sky1: "--bo-sky-1", sky2: "--bo-sky-2", sky3: "--bo-sky-3", sky4: "--bo-sky-4",
  far: "--bo-far", mid: "--bo-mid", near: "--bo-near", rock: "--bo-rock", water: "--bo-water",
  light: "--bo-light", light2: "--bo-light-2", lamp: "--bo-lamp",
  rival: "--bo-rival", rival2: "--bo-rival-2",
  storm: "--bo-storm", storm2: "--bo-storm-2", eye: "--bo-eye", bolt: "--bo-bolt", danfo: "--bo-danfo",
} as const;

export type ScenePalette = Record<keyof typeof TOKENS, string>;

export function readPalette(el: Element): ScenePalette {
  const style = getComputedStyle(el);
  return Object.fromEntries(Object.entries(TOKENS).map(([k, token]) => [k, style.getPropertyValue(token).trim()])) as ScenePalette;
}

/** A six-digit hex token colour with an alpha, for canvas gradients. */
export function fade(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

export type Ctx = CanvasRenderingContext2D;
export type Paint = (ctx: Ctx) => void;

export function makeCanvas(w: number, h: number, scale = 1): { canvas: HTMLCanvasElement; ctx: Ctx } {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(w * scale));
  canvas.height = Math.max(1, Math.ceil(h * scale));
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  return { canvas, ctx };
}

/** One thing in the city that can be lit: its dark shape is in the base picture, its lights are kept apart. */
export interface Piece {
  /** Centre, 0 to 1 across the scene: which side of the light's edge it is on. */
  at: number;
  x: number;
  y: number;
  w: number;
  h: number;
  lit: HTMLCanvasElement;
  ctx: Ctx;
  rival?: HTMLCanvasElement;
  /** How lit it is now, 0 to 1. */
  level: number;
  /** A little randomness, so a street does not switch on as one block. */
  jitter: number;
}

const PAD = 14;

/** Collects a city: dark shapes painted once into the base picture, and each one's lights as a sprite. */
export class Builder {
  readonly pieces: Piece[] = [];

  constructor(
    readonly base: Ctx,
    readonly w: number,
    /** The ground line; everything stands on it. */
    readonly gy: number,
    readonly scale: number,
    readonly rng: Rng,
    readonly pal: ScenePalette,
  ) {}

  /** The scene's unit: about a small building's width. */
  get u(): number {
    return Math.min(this.w / 10, this.gy / 5);
  }

  /** `slices` cuts a wide landmark's lights into upright strips, so the edge of the light can cross it. */
  add(x: number, y: number, w: number, h: number, dark: Paint, lights: Paint, slices = 1): void {
    dark(this.base);
    // Whatever stands in front hides the lights behind it.
    for (const p of this.pieces) {
      if (p.x > x + w || p.x + p.w < x || p.y > y + h) continue;
      p.ctx.save();
      p.ctx.globalCompositeOperation = "destination-out";
      dark(p.ctx);
      p.ctx.restore();
    }
    const { canvas, ctx } = makeCanvas(w + PAD * 2, h + PAD * 2, this.scale);
    ctx.translate(PAD - x, PAD - y);
    lights(ctx);
    const step = w / slices;
    for (let i = 0; i < slices; i++) {
      const left = i === 0 ? -PAD : step * i;
      const right = i === slices - 1 ? w + PAD : step * (i + 1);
      const at = (x + step * (i + 0.5)) / this.w;
      const place = { at, x: x + left, y: y - PAD, w: right - left, h: h + PAD * 2, level: 0, jitter: slices > 1 ? 0 : (this.rng() - 0.5) * 0.05 };
      if (slices === 1) {
        this.pieces.push({ ...place, lit: canvas, ctx });
        continue;
      }
      const cut = makeCanvas(right - left, h + PAD * 2, this.scale);
      cut.ctx.drawImage(canvas, -(left + PAD), 0, w + PAD * 2, h + PAD * 2);
      cut.ctx.translate(-(x + left), PAD - y);
      this.pieces.push({ ...place, lit: cut.canvas, ctx: cut.ctx });
    }
  }

  /** Two players: the same lights again in the second player's colour. */
  tintRival(): void {
    for (const p of this.pieces) {
      const { canvas, ctx } = makeCanvas(p.lit.width, p.lit.height);
      ctx.drawImage(p.lit, 0, 0);
      ctx.globalCompositeOperation = "source-atop";
      ctx.globalAlpha = 0.88;
      ctx.fillStyle = this.pal.rival;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      p.rival = canvas;
    }
  }
}

/** A soft round glow, for lamps, beacons and floodlights. */
export function glow(ctx: Ctx, x: number, y: number, r: number, colour: string, alpha = 0.8): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, fade(colour, alpha));
  g.addColorStop(0.35, fade(colour, alpha * 0.35));
  g.addColorStop(1, fade(colour, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}
