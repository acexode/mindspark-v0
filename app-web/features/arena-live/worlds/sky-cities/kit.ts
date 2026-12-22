import { seededRng, type Rng } from "@/lib/domain/utme/random";
import { makeCanvas, mix } from "../../stage/paint";
import type { Ctx, Palette } from "../../stage/types";

/**
 * What a city is built with. Everything is painted once with the light coming from the right (the sun); a city on the
 * other side of the sky is the same picture turned round. Windows are kept as a list, not painted, so they can go out.
 */
export interface Win {
  x: number;
  y: number;
  w: number;
  h: number;
  arch: boolean;
  /** 0 warm, 1 the city's own colour, 2 white. */
  tone: 0 | 1 | 2;
  /** The shine at which it comes on, 0 to 1: neighbours are close together, so lights go out by the street. */
  k: number;
}

/** Light lying on a wall or a roof, thrown by lamps out of sight. */
export interface Wash {
  x: number;
  y: number;
  rx: number;
  ry: number;
  tone: Win["tone"];
  k: number;
}

export interface CityPlan {
  /** Where its beam starts. */
  mast: [number, number];
  paint(kit: Kit): void;
}

/** The picture's box round the middle of the deck, in the city's own units. */
export const BOX = { left: -205, top: -235, w: 410, h: 372 };

type Point = [number, number];
/** From the shadow side to the lit side. */
export type Stone = [string, string, string];

export class Kit {
  wins: Win[] = [];
  washes: Wash[] = [];
  readonly rng: Rng;
  private probe = makeCanvas(1, 1).ctx;

  constructor(readonly ctx: Ctx, readonly pal: Palette, seed: string) {
    this.rng = seededRng(`sky:${seed}`);
  }

  /** A stone's shades, from the palette: "clay" is clay3, clay2, clay1. */
  stone(name: string): Stone {
    return [this.pal[`${name}3`]!, this.pal[`${name}2`]!, this.pal[`${name}1`]!];
  }

  /** Dark on the left, bright on the right, the way the sun falls across something round. */
  across(x0: number, x1: number, [dark, mid, lit]: Stone, bright = 1): CanvasGradient {
    const g = this.ctx.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, dark);
    g.addColorStop(0.55, mix(dark, mid, 0.35 + 0.65 * bright));
    g.addColorStop(0.93, mix(mid, lit, bright));
    g.addColorStop(1, mix(mid, lit, 0.55 * bright));
    return g;
  }

  /** Fills a shape, and takes away any window it now stands in front of. */
  solid(path: Path2D, fill: string | CanvasGradient): void {
    this.ctx.fillStyle = fill;
    this.ctx.fill(path);
    this.wins = this.wins.filter((w) => !this.probe.isPointInPath(path, w.x + w.w / 2, w.y + w.h / 2));
  }

  poly(points: Point[], fill: string | CanvasGradient): Path2D {
    const p = new Path2D();
    points.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
    p.closePath();
    this.solid(p, fill);
    return p;
  }

  /** A tower of any taper: `w` at the foot, `top` at the head. */
  tower(x: number, foot: number, w: number, tall: number, stone: Stone, top = w, bright = 1): void {
    this.poly([[x - w / 2, foot], [x - top / 2, foot - tall], [x + top / 2, foot - tall], [x + w / 2, foot]], this.across(x - w / 2, x + w / 2, stone, bright));
  }

  dome(x: number, foot: number, rx: number, ry: number, stone: Stone, bright = 1): void {
    const p = new Path2D();
    p.ellipse(x, foot, rx, ry, 0, Math.PI, 0);
    p.closePath();
    const g = this.ctx.createRadialGradient(x + rx * 0.5, foot - ry * 0.62, rx * 0.05, x + rx * 0.2, foot - ry * 0.3, rx * 1.25);
    g.addColorStop(0, mix(stone[1], stone[2], bright));
    g.addColorStop(0.4, stone[1]);
    g.addColorStop(1, stone[0]);
    this.solid(p, g);
  }

  disc(x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient): void {
    const p = new Path2D();
    p.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    this.solid(p, fill);
  }

  line(points: Point[], width: number, colour: string): void {
    const { ctx } = this;
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  }

  /** Neighbouring windows share a street, so a hit puts out a block and not a scatter of dots. */
  win(x: number, y: number, w: number, h: number, tone: Win["tone"] = 0, arch = false): void {
    const street = Math.sin(Math.round(x / 26) * 12.9 + Math.round(y / 30) * 78.2) * 43758.5;
    const k = 0.02 + 0.94 * ((street - Math.floor(street)) * 0.66 + this.rng() * 0.34);
    this.wins.push({ x, y, w, h, arch, tone, k });
  }

  wash(x: number, y: number, rx: number, ry: number, tone: Win["tone"] = 0, k = this.rng() * 0.8): void {
    this.washes.push({ x, y, rx, ry, tone, k });
  }

  /** Rows of windows inside a rectangle. `gaps` is the share left dark for good. */
  grid(x: number, y: number, w: number, h: number, cols: number, rows: number, o: { tone?: Win["tone"]; arch?: boolean; gaps?: number; fill?: number } = {}): void {
    const [cw, ch] = [w / cols, h / rows];
    const fill = o.fill ?? 0.55;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (this.rng() < (o.gaps ?? 0.12)) continue;
        this.win(x + (c + (1 - fill) / 2) * cw, y + (r + 0.22) * ch, cw * fill, ch * 0.56, o.tone ?? 0, o.arch);
      }
    }
  }

  /** A band of windows round something round: closer together towards its edges. */
  ring(x: number, y: number, rx: number, dip: number, count: number, w: number, h: number, tone: Win["tone"] = 0, arch = false): void {
    for (let i = 0; i < count; i++) {
      const a = ((i + 0.5) / count - 0.5) * Math.PI * 0.94;
      const wide = Math.max(0.7, w * Math.cos(a));
      this.win(x + Math.sin(a) * rx - wide / 2, y + Math.cos(a) * dip, wide, h, tone, arch);
    }
  }

  /** A small wood under a glass dome. */
  garden(x: number, foot: number, rx: number, ry: number): void {
    const { ctx, pal } = this;
    this.disc(x, foot, rx, rx * 0.16, mix(pal.leaf2!, pal.space1!, 0.35));
    for (let i = 0; i < 9; i++) {
      const at = ((i + 0.5) / 9 - 0.5) * 1.5 * rx;
      const tall = ry * (0.34 + this.rng() * 0.36) * (1 - Math.abs(at / rx) * 0.55);
      ctx.fillStyle = mix(pal.leaf2!, pal.leaf1!, 0.12 + this.rng() * 0.4 + (at / rx) * 0.28);
      ctx.beginPath();
      ctx.ellipse(at + x, foot - tall * 0.72, rx * 0.17, tall * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
      this.win(at + x - 0.7, foot - tall * 0.5, 1.4, 1.4, 1);
    }
    const p = new Path2D();
    p.ellipse(x, foot, rx, ry, 0, Math.PI, 0);
    const g = ctx.createLinearGradient(x - rx, 0, x + rx, 0);
    g.addColorStop(0, `${pal.glass2!}22`);
    g.addColorStop(0.7, `${pal.glass1!}26`);
    g.addColorStop(1, `${pal.glass1!}88`);
    ctx.fillStyle = g;
    ctx.fill(p);
    ctx.strokeStyle = `${pal.glass1!}b0`;
    ctx.lineWidth = 0.9;
    ctx.stroke(p);
    ctx.lineWidth = 0.5;
    for (const k of [0.38, 0.76]) {
      ctx.beginPath();
      ctx.ellipse(x, foot, rx * k, ry, 0, Math.PI, 0);
      ctx.stroke();
    }
  }
}
