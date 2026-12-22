import { hexOf, middle, type HexId } from "@/lib/domain/arena-live/worlds/hex";
import { fade, noise2 } from "../../stage/paint";
import type { Ctx, Frame, Palette } from "../../stage/types";
import { RISE, type Camera, type Spot } from "./camera";
import type { Relief } from "./relief";

/** Small things that move, or that have to be drawn again over what stands behind them. */

/** The sun on a pond: short bright strokes that come and go. */
export function drawWater(ctx: Ctx, p: Spot, t: number, pal: Palette): void {
  ctx.lineCap = "round";
  for (let i = 0; i < 9; i++) {
    const on = Math.sin(t * (1.1 + noise2(i, 1)) + i * 2.3);
    if (on < 0) continue;
    const a = noise2(i, 4) * Math.PI * 2;
    const d = noise2(i, 5) * 0.46;
    const [x, y] = [p.x + Math.cos(a) * d * p.s, p.y + Math.sin(a) * d * p.s * 0.6];
    ctx.strokeStyle = fade(pal.moringa!, on * 0.85);
    ctx.lineWidth = Math.max(1, p.s * 0.03);
    ctx.beginPath();
    ctx.moveTo(x - p.s * 0.09 * on, y);
    ctx.lineTo(x + p.s * 0.09 * on, y);
    ctx.stroke();
  }
}

/** A rock, cut out of the painted ground and laid over the trees behind it. The shapes are the ones in relief.ts. */
export function drawRock(ctx: Ctx, id: HexId, bare: HTMLCanvasElement, f: Frame, cam: Camera, relief: Relief): void {
  const m = middle(id);
  const { q, r } = hexOf(id);
  const lean = noise2(q, r) - 0.5;
  const base = relief.height(m.x, m.y + 0.62);
  ctx.save();
  ctx.beginPath();
  for (const [dx, dy, wide, high] of [[lean * 0.25, -0.12, 0.6, 1.06], [-0.42 - lean * 0.2, 0.18, 0.34, 0.56], [0.4 - lean * 0.2, 0.26, 0.32, 0.4]] as const) {
    const p = cam.at(m.x + dx, m.y + dy, base);
    const up = high * p.s * RISE;
    ctx.moveTo(p.x + wide * p.s, p.y);
    ctx.ellipse(p.x, p.y, wide * p.s, up, 0, 0, Math.PI, true);
    ctx.ellipse(p.x, p.y, wide * p.s, wide * p.s * 0.45, 0, Math.PI, 0, true);
  }
  ctx.clip();
  const p = cam.at(m.x, m.y, base);
  const k = bare.width / f.w;
  const [x, y, w, h] = [p.x - p.s, p.y - p.s * 1.4, p.s * 2, p.s * 2.2];
  ctx.drawImage(bare, x * k, y * k, w * k, h * k, x, y, w, h);
  ctx.restore();
}

export function drawBirds(ctx: Ctx, birds: ReadonlyArray<{ x: number; y: number; h: number; wing: number; way: number }>, cam: Camera, relief: Relief, pal: Palette): void {
  for (const b of birds) {
    const p = cam.at(b.x, b.y, relief.height(b.x, b.y) + b.h);
    const foot = cam.at(b.x + b.h * 1.4, b.y + 0.3, relief.height(b.x, b.y));
    const s = Math.max(6, p.s * 0.2);
    ctx.fillStyle = fade(pal.shade!, 0.2);
    ctx.beginPath();
    ctx.ellipse(foot.x, foot.y, s * 0.8, s * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.moringa!;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, s * 0.5, s * 0.15, 0, 0, Math.PI * 2);
    ctx.fill();
    const lift = b.wing * s * 0.62;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(p.x - s * 0.2, p.y);
      ctx.quadraticCurveTo(p.x + side * s * 0.5, p.y - lift * 1.2 - s * 0.1, p.x + side * s * 1.15, p.y - lift);
      ctx.quadraticCurveTo(p.x + side * s * 0.5, p.y - lift * 0.5 + s * 0.12, p.x + s * 0.2, p.y);
      ctx.fill();
    }
  }
}
