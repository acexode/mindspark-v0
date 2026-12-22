import { clamp, fade, glow, makeCanvas, mix, noise2 } from "../../stage/paint";
import type { Ctx, Frame, Palette } from "../../stage/types";
import type { Layout } from "./layout";
import { waterAt } from "./sea";

/** Everything else that lives here: shoals, jellyfish, a whale going over, moonlight and the snow that never stops. */
export class Life {
  private f!: Frame;
  private l!: Layout;
  private ray!: HTMLCanvasElement;
  private bell!: HTMLCanvasElement;
  private whale!: HTMLCanvasElement;
  private jellies: Array<{ x: number; y: number; r: number; k: number }> = [];

  constructor(private pal: Palette) {}

  resize(f: Frame, l: Layout): void {
    this.f = f;
    this.l = l;
    const { pal } = this;
    const ray = makeCanvas(64, 256);
    const down = ray.ctx.createLinearGradient(0, 0, 0, 256);
    down.addColorStop(0, fade(pal.foam!, 0.42));
    down.addColorStop(0.4, fade(pal.sea1!, 0.2));
    down.addColorStop(1, fade(pal.sea1!, 0));
    ray.ctx.fillStyle = down;
    ray.ctx.fillRect(0, 0, 64, 256);
    ray.ctx.globalCompositeOperation = "destination-in";
    const across = ray.ctx.createLinearGradient(0, 0, 64, 0);
    across.addColorStop(0, fade(pal.foam!, 0));
    across.addColorStop(0.5, pal.foam!);
    across.addColorStop(1, fade(pal.foam!, 0));
    ray.ctx.fillStyle = across;
    ray.ctx.fillRect(0, 0, 64, 256);
    this.ray = ray.canvas;

    const bell = makeCanvas(120, 120, f.scale);
    const c = bell.ctx;
    glow(c, 60, 56, 58, pal.jelly!, 0.5);
    const g = c.createRadialGradient(60, 40, 2, 60, 54, 34);
    g.addColorStop(0, fade(pal.foam!, 0.85));
    g.addColorStop(0.35, fade(pal.jelly!, 0.72));
    g.addColorStop(1, fade(pal.jelly!, 0.2));
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(30, 60);
    c.bezierCurveTo(30, 18, 90, 18, 90, 60);
    for (let i = 5; i >= 0; i--) c.quadraticCurveTo(30 + i * 10 + 5, 68, 30 + i * 10, 60);
    c.fill();
    c.strokeStyle = fade(pal.foam!, 0.6);
    c.lineWidth = 1.4;
    c.stroke();
    // Fine ribs over the bell.
    c.strokeStyle = fade(pal.foam!, 0.28);
    for (const k of [-0.62, -0.22, 0.22, 0.62]) {
      c.beginPath();
      c.moveTo(60 + k * 8, 30);
      c.quadraticCurveTo(60 + k * 44, 40, 60 + k * 46, 60);
      c.stroke();
    }
    this.bell = bell.canvas;

    const whale = makeCanvas(600, 220);
    whale.ctx.fillStyle = mix(pal.sea4!, pal.sea3!, 0.4);
    whale.ctx.fill(new Path2D("M20 112C40 64 150 44 260 58C360 68 430 96 500 100C528 86 548 60 588 56C584 82 566 100 548 110C566 122 580 142 584 164C546 156 524 132 500 122C430 142 380 150 330 150C322 176 292 204 262 210C262 186 268 166 262 154C170 160 60 160 20 112Z"));
    this.whale = whale.canvas;

    const wide = l.right - l.left;
    this.jellies = Array.from({ length: Math.max(4, Math.min(7, Math.round(wide / 130))) }, (_, i) => ({ x: l.left + wide * (0.05 + noise2(i, 4) * 0.9), y: 1.2 + noise2(i, 8) * 3.4, r: (0.34 + noise2(i, 2) ** 2 * 0.5) * Math.max(0.6, l.s), k: i * 1.9 }));
  }

  /** What is behind the divers. */
  behind(ctx: Ctx, t: number): void {
    const { l } = this;
    const deep = l.floor - l.surface;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 6; i++) {
      const x = l.left + (l.right - l.left) * (i + noise2(i, 11)) / 5.4 + Math.sin(t * 0.13 + i) * 20;
      ctx.globalAlpha = 0.3 + 0.26 * Math.sin(t * 0.31 + i * 2.2);
      ctx.save();
      ctx.transform(1, 0, -0.32, 1, x, l.surface);
      ctx.drawImage(this.ray, 0, 0, (l.right - l.left) * (0.06 + noise2(i, 12) * 0.1), deep * (0.5 + noise2(i, 13) * 0.34));
      ctx.restore();
    }
    ctx.restore();

    const long = clamp((l.right - l.left) * 0.42, 150, 420);
    const along = ((t + 26) % 58) / 40;
    if (along < 1) {
      ctx.globalAlpha = 0.5 * Math.sin(along * Math.PI);
      ctx.drawImage(this.whale, l.right + long * 0.3 - along * (l.right - l.left + long * 1.6), l.surface + l.step * (0.75 + Math.sin(t * 0.25) * 0.1), long, long * 0.367);
      ctx.globalAlpha = 1;
    }
    for (let i = 0; i < 3; i++) this.shoal(ctx, t, i);
    for (const j of this.jellies) this.jelly(ctx, t, j);
  }

  private shoal(ctx: Ctx, t: number, i: number): void {
    const { l, pal } = this;
    const wide = l.right - l.left;
    const dir = i % 2 ? -1 : 1;
    const trip = (t * (0.014 + i * 0.004) + i * 0.37 + 0.2) % 1.3;
    const cx = dir > 0 ? l.left - wide * 0.15 + trip * wide : l.right + wide * 0.15 - trip * wide;
    const cy = l.surface + l.step * ([0.85, 2.55, 3.7][i]! + Math.sin(t * 0.3 + i) * 0.14);
    ctx.fillStyle = mix(waterAt(l, cy, pal), pal.foam!, 0.42 - i * 0.09);
    ctx.beginPath();
    for (let k = 0; k < 26; k++) {
      const a = k * 2.4;
      const r = Math.sqrt(k) * 11 * l.s;
      const x = cx + Math.cos(a) * r * 2.1 + Math.sin(t * 1.4 + k) * 4;
      const y = cy + Math.sin(a) * r * 0.72 + Math.cos(t * 1.1 + k * 0.7) * 3;
      const s = (3.4 + (k % 3)) * Math.max(0.6, l.s);
      ctx.moveTo(x + dir * s * 1.5, y);
      ctx.quadraticCurveTo(x, y - s * 0.75, x - dir * s, y);
      ctx.lineTo(x - dir * s * 1.8, y - s * 0.55);
      ctx.lineTo(x - dir * s * 1.8, y + s * 0.55);
      ctx.lineTo(x - dir * s, y);
      ctx.quadraticCurveTo(x, y + s * 0.75, x + dir * s * 1.5, y);
    }
    ctx.fill();
  }

  private jelly(ctx: Ctx, t: number, j: { x: number; y: number; r: number; k: number }): void {
    const { l, pal } = this;
    const beat = Math.sin(t * 1.5 + j.k);
    const [x, y] = [j.x + Math.sin(t * 0.17 + j.k) * 24, l.surface + l.step * (j.y + Math.sin(t * 0.21 + j.k * 2) * 0.24) - beat * 3];
    const r = j.r;
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = fade(pal.jelly!, 0.42);
    ctx.beginPath();
    for (let i = -2; i <= 2; i++) {
      ctx.moveTo(x + i * 8 * r, y + 4 * r);
      ctx.bezierCurveTo(x + i * 9 * r + Math.sin(t * 1.4 + i) * 7 * r, y + 22 * r, x + i * 5 * r - Math.sin(t * 1.4 + i) * 8 * r, y + 38 * r, x + i * 7 * r + Math.sin(t + i * 2) * 7 * r, y + (52 + (i % 2) * 12) * r);
    }
    ctx.stroke();
    const [w, h] = [120 * r * (1 + beat * 0.09), 120 * r * (1 - beat * 0.08)];
    ctx.drawImage(this.bell, x - w / 2, y - h * 0.5, w, h);
  }

  /** Marine snow, over everything. */
  snow(ctx: Ctx, t: number): void {
    const { l, f, pal } = this;
    const deep = f.h - l.surface;
    for (let layer = 0; layer < 3; layer++) {
      ctx.fillStyle = fade(pal.foam!, 0.14 + layer * 0.12);
      const size = 1 + layer * 0.7;
      for (let i = 0; i < 34; i++) {
        const n = i + layer * 50;
        const y = l.surface + 8 + ((noise2(n, 1) + t * (0.008 + layer * 0.006)) % 1) * deep;
        ctx.fillRect((noise2(n, 2) * f.w + Math.sin(t * 0.4 + n) * 12 + f.w) % f.w, y, size, size);
      }
    }
  }

  /** The skin of the sea: a bright, moving line, and moonlight broken across it. */
  surface(ctx: Ctx, t: number, moonX: number): void {
    const { l, f, pal } = this;
    const wave = (x: number) => l.surface + Math.sin(x * 0.018 + t * 1.1) * 2.4 + Math.sin(x * 0.041 - t * 1.6) * 1.4;
    const g = ctx.createLinearGradient(0, l.surface - 3, 0, l.surface + 26);
    g.addColorStop(0, fade(pal.foam!, 0.5));
    g.addColorStop(0.16, fade(pal.sea1!, 0.55));
    g.addColorStop(1, fade(pal.sea1!, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, l.surface + 28);
    for (let x = 0; x <= f.w + 12; x += 12) ctx.lineTo(x, wave(x));
    ctx.lineTo(f.w + 12, l.surface + 28);
    ctx.fill();
    ctx.lineCap = "round";
    for (let i = 0; i < 26; i++) {
      const n = noise2(i, Math.floor(t * 1.8 + noise2(i, 3) * 4));
      const y = l.surface + 3 + (i % 9) * 2.6;
      const x = moonX + (n - 0.5) * (60 + (i % 9) * 26);
      ctx.strokeStyle = fade(pal.moon!, 0.5 * (1 - (i % 9) / 10));
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x - 4 - n * 12, y);
      ctx.lineTo(x + 4 + n * 12, y);
      ctx.stroke();
    }
  }
}
