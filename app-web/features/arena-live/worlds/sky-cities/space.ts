import { seededRng } from "@/lib/domain/utme/random";
import { fade, glow, makeCanvas, mix, noise2 } from "../../stage/paint";
import type { Ctx, Frame, Palette } from "../../stage/types";
import { drawEarth } from "./earth";

/** Everything that does not move behind the cities, painted once: deep space, the nebula and the edge of the world. */
export function paintSky(frame: Frame, sun: { x: number; y: number }, earthTop: number, pal: Palette): HTMLCanvasElement {
  const { w, h, focus } = frame;
  const { canvas, ctx } = makeCanvas(w, h, frame.scale);
  const g = ctx.createLinearGradient(0, 0, 0, earthTop);
  g.addColorStop(0, pal.space1!);
  g.addColorStop(0.55, mix(pal.space1!, pal.space2!, 0.75));
  g.addColorStop(1, mix(pal.space2!, pal.space3!, 0.55));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  nebula(ctx, w, focus.y + focus.h, pal);
  const rng = seededRng("sky:dust");
  for (let i = 0; i < (w * h) / 1_500; i++) {
    ctx.fillStyle = fade(rng() > 0.7 ? pal.earth2! : pal.spark!, 0.12 + rng() ** 3 * 0.6);
    const size = 0.6 + rng() ** 4 * 1;
    ctx.fillRect(rng() * w, rng() * h, size, size);
  }
  glow(ctx, sun.x, sun.y, Math.min(w, h) * 0.55, pal.nebula1!, 0.24);
  drawEarth(ctx, w, h, earthTop, pal);
  return canvas;
}

/** A river of gas from one corner to the other, with dark lanes through it. Painted small and stretched, which keeps it soft. */
function nebula(sky: Ctx, w: number, h: number, pal: Palette): void {
  const rng = seededRng("sky:gas");
  const along = (k: number) => ({ x: w * (-0.05 + k * 1.1), y: h * (0.62 - k * 0.52 + Math.sin(k * 5) * 0.09) });
  const { canvas, ctx } = makeCanvas(w, h, 1 / 5);
  const cloud = (x: number, y: number, r: number, turn: number, flat: number, colour: string, alpha: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    ctx.scale(1, flat);
    glow(ctx, 0, 0, r, colour, alpha);
    ctx.restore();
  };
  for (let i = 0; i < 80; i++) {
    const k = rng();
    const p = along(k);
    const colour = k < 0.36 ? pal.nebula2! : k < 0.7 ? pal.nebula1! : rng() > 0.45 ? pal.nebula3! : pal.nebula2!;
    cloud(p.x + (rng() - 0.5) * w * 0.12, p.y + (rng() + rng() - 1) * h * 0.32, h * (0.12 + rng() * 0.24), -0.5 + rng() * 0.5, 0.4 + rng() * 0.3, colour, 0.13);
  }
  for (let i = 0; i < 40; i++) {
    const p = along(rng());
    cloud(p.x, p.y + (rng() - 0.5) * h * 0.2, h * (0.08 + rng() * 0.17), -0.42 + rng() * 0.3, 0.2, pal.space1!, 0.32);
  }
  for (let i = 0; i < 16; i++) {
    const p = along(0.25 + rng() * 0.6);
    cloud(p.x, p.y + (rng() - 0.5) * h * 0.12, h * (0.04 + rng() * 0.09), -0.4, 0.4, mix(pal.nebula1!, pal.sun!, rng() * 0.6), 0.2);
  }
  // Down and up again: averages away the grain that faint gradients leave behind.
  const fine = makeCanvas(w, h, 1 / 22);
  fine.ctx.imageSmoothingQuality = ctx.imageSmoothingQuality = "high";
  fine.ctx.drawImage(canvas, 0, 0, w, h);
  ctx.globalCompositeOperation = "copy";
  ctx.drawImage(fine.canvas, 0, 0, w, h);
  sky.save();
  sky.imageSmoothingQuality = "high";
  sky.drawImage(canvas, -w * 0.04, -h * 0.04, w * 1.08, h * 1.08);
  sky.restore();
  // Young stars where the gas is thick.
  for (let i = 0; i < 90; i++) {
    const p = along(rng());
    const [x, y, s] = [p.x + (rng() - 0.5) * 60, p.y + (rng() + rng() - 1) * h * 0.2, rng() ** 3];
    sky.fillStyle = fade(pal.spark!, 0.35 + s * 0.6);
    sky.fillRect(x, y, 0.8 + s, 0.8 + s);
  }
}

interface Star {
  x: number;
  y: number;
  size: number;
  depth: number;
  colour: string;
  cross: boolean;
}

/** The stars that move: three depths, sliding past slowly, a few of them bright enough to flare. */
export class Stars {
  private stars: Star[];

  constructor(private w: number, private h: number, private pal: Palette) {
    const n = Math.round(Math.min(150, w / 9));
    this.stars = Array.from({ length: n }, (_, i) => {
      const depth = i % 9 === 0 ? 1 : i % 3 === 0 ? 0.55 : 0.28;
      return { x: noise2(i, 1) * w, y: noise2(i, 2) * h, size: 0.8 + depth * 1.3 * noise2(i, 3), depth, colour: [pal.spark!, pal.earth2!, pal.sun!][i % 3]!, cross: i % 9 === 0 && noise2(i, 4) > 0.35 };
    });
  }

  draw(ctx: Ctx, t: number): void {
    const { w } = this;
    this.stars.forEach((s, i) => {
      const x = (((s.x - t * s.depth * 2.4) % w) + w) % w;
      const shine = 0.55 + 0.45 * Math.sin(t * (0.7 + noise2(i, 5) * 1.6) + i);
      ctx.fillStyle = fade(s.colour, shine);
      ctx.fillRect(x - s.size / 2, s.y - s.size / 2, s.size, s.size);
      if (!s.cross) return;
      const arm = 3 + shine * 5;
      ctx.fillStyle = fade(s.colour, shine * 0.5);
      ctx.fillRect(x - arm, s.y - 0.35, arm * 2, 0.7);
      ctx.fillRect(x - 0.35, s.y - arm, 0.7, arm * 2);
    });
  }
}
