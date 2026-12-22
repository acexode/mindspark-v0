import { clamp, fade, glow, makeCanvas, mix, noise2 } from "../../stage/paint";
import type { Ctx, Frame, Palette, Rect } from "../../stage/types";
import { wander } from "./relief";
import { KINDS, stand, type Sprite } from "./trees";

/** The sky, and on the horizon the forest each village has grown so far: the standings, as a skyline. */

/** How much of the stage is sky. The words over it (hud.tsx) are laid out from the same numbers. */
export const skyHeight = (stage: number) => (stage > 420 ? 84 : 52);
export const skySide = (width: number) => (width > 620 ? 146 : 58);

export function paintSky(f: Frame, horizon: number, scale: number, pal: Palette): HTMLCanvasElement {
  const { w } = f;
  const h = horizon + 26;
  const { canvas, ctx } = makeCanvas(w, h, scale);
  const g = ctx.createLinearGradient(0, 0, 0, horizon);
  g.addColorStop(0, pal.noon!);
  g.addColorStop(0.62, mix(pal.noon!, pal.sky!, 0.66));
  g.addColorStop(1, pal.sky!);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const [sx, sy] = [Math.max(46, w * 0.07), horizon * 0.62];
  glow(ctx, sx, sy, horizon * 1.9, pal.dust!, 0.95);
  ctx.fillStyle = pal.moringa!;
  ctx.beginPath();
  ctx.arc(sx, sy, Math.max(13, horizon * 0.13), 0, Math.PI * 2);
  ctx.fill();
  // Thin high cloud, combed by the wind.
  for (let i = 0; i < 9; i++) {
    const [x, y] = [noise2(i, 2) * w * 1.1, horizon * (0.08 + noise2(i, 5) * 0.5)];
    const long = 90 + noise2(i, 8) * 210;
    for (let k = 0; k < 4; k++) {
      ctx.fillStyle = fade(pal.moringa!, 0.16);
      ctx.beginPath();
      ctx.ellipse(x + k * long * 0.13, y + k * 2.4, long * (0.5 - k * 0.08), 2.6 + noise2(i, k) * 2.6, -0.02, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Dunes too far off to have any detail.
  [[0.62, 17, 0.006], [0.4, 9, 0.011]].forEach(([pale, high, wide], i) => {
    ctx.fillStyle = mix(pal.sand2!, pal.sky!, pale!);
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w + 8; x += 8) ctx.lineTo(x, horizon + 2 - wander(x * wide! + i * 13, i * 7) * high! * clamp(horizon / 110, 0.5, 1.2));
    ctx.lineTo(w, h);
    ctx.fill();
  });
  return canvas;
}

/** One village's forest on the horizon: wider and taller with every patch it holds. */
function drawGrove(ctx: Ctx, trees: Sprite[], x: number, base: number, room: number, patches: number, sky: number, thin = 1): void {
  const n = Math.min(34, Math.round(patches * thin));
  const step = Math.min((sky * 0.13) / thin, (room * 0.84) / Math.max(1, n));
  const peak = sky * (0.3 + Math.min(0.42, patches * 0.017));
  // From the outside in, so the tall middle stands in front.
  for (let i = n - 1; i >= 0; i--) {
    const side = i % 2 ? 1 : -1;
    const off = side * Math.ceil(i / 2) * step * 1 + (noise2(i, 3) - 0.5) * step * 0.7;
    const slope = 1 - (Math.ceil(i / 2) / Math.max(4, n / 2 + 1)) * 0.55;
    const tall = Math.max(sky * 0.2, peak * slope * (0.86 + noise2(i, 9) * 0.28)) * clamp(patches * thin - i + 0.35, 0.2, 1);
    stand(ctx, trees[i % KINDS]!, x + off, base + 3 + (i % 3) * 1.5, tall);
  }
}

/** The forests on the horizon, kept as a picture and painted again only when one has grown or shrunk. */
export class Skyline {
  private canvas: HTMLCanvasElement;
  private ctx: Ctx;
  private shows = "";

  constructor(private stage: Rect, private sky: number, scale: number, private side: number) {
    ({ canvas: this.canvas, ctx: this.ctx } = makeCanvas(stage.w, sky + 12, scale));
  }

  draw(ctx: Ctx, trees: Sprite[][], patches: number[]): void {
    const { stage, sky } = this;
    const shows = patches.map((n) => n.toFixed(1)).join();
    if (shows !== this.shows) {
      this.shows = shows;
      this.ctx.clearRect(0, 0, stage.w, sky + 12);
      const room = (stage.w - this.side * 2) / patches.length;
      // A baobab is so broad that fewer of them make as big a wood.
      patches.forEach((n, t) => drawGrove(this.ctx, trees[t]!, this.side + room * (t + 0.5), sky, room, n, sky, t === 1 ? 0.38 : 1));
    }
    ctx.drawImage(this.canvas, stage.x, stage.y, stage.w, sky + 12);
  }
}
