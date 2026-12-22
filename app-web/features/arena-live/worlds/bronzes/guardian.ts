import { seededRng } from "@/lib/domain/utme/random";
import { clamp, ease, fade, glow, makeCanvas, mix } from "../../stage/paint";
import type { Ctx, Frame, Palette } from "../../stage/types";
import { arm } from "./arm";
import type { Layout } from "./layout";
import { fan } from "./reef";

/** What sleeps at the bottom. Old, vast, and easily taken for a reef until she opens an eye. */
export class Guardian {
  private head!: HTMLCanvasElement;
  private x = 0;
  private base = 0;
  /** Half her width, and her height. */
  private g = 0;
  private tall = 0;
  private bottom = 0;
  private w = 0;
  private spots: Array<{ x: number; y: number; r: number; k: number }> = [];
  /** 0 asleep, 1 wide awake. `stir` is one eye only. */
  awake = 0;
  stir = 0;
  private look = 0;

  constructor(private pal: Palette) {}

  resize(f: Frame, l: Layout): void {
    this.w = f.w;
    this.x = (l.left + l.right) / 2;
    this.bottom = l.camera === "deck" ? f.focus.y + f.focus.h * 1.3 : f.focus.y + f.focus.h;
    this.tall = Math.max(60, (this.bottom - l.floor) * 1.04);
    this.base = this.bottom + this.tall * 0.12;
    this.g = Math.min((l.right - l.left) * 0.33, this.tall * 2.5);
    const { g, tall, pal } = this;
    const { canvas, ctx } = makeCanvas(g * 2.4, tall * 1.7, Math.min(1, f.scale));
    ctx.translate(g * 1.2, tall * 1.7);
    const skin = ctx.createLinearGradient(0, -tall * 1.1, 0, 0);
    skin.addColorStop(0, mix(pal.guardian!, pal.sea2!, 0.42));
    skin.addColorStop(0.4, pal.guardian!);
    skin.addColorStop(1, mix(pal.guardian!, pal.sea4!, 0.7));
    ctx.fillStyle = skin;
    const dome = new Path2D();
    dome.moveTo(-g, 0);
    dome.bezierCurveTo(-g * 1.02, -tall * 0.62, -g * 0.7, -tall * 0.86, -g * 0.34, -tall * 1.02);
    dome.bezierCurveTo(-g * 0.12, -tall * 1.13, g * 0.14, -tall * 1.12, g * 0.36, -tall);
    dome.bezierCurveTo(g * 0.72, -tall * 0.84, g * 1.02, -tall * 0.6, g, 0);
    dome.closePath();
    const rng = seededRng("guardian");
    // What has grown on her while she slept.
    ctx.lineCap = "round";
    for (const [k, y, size, colour] of [[-0.42, -0.95, 0.42, pal.jelly!], [0.24, -1.03, 0.5, pal.patina!], [0.5, -0.9, 0.32, pal.coral!], [-0.2, -1.05, 0.26, pal.coral2!]] as const) {
      ctx.strokeStyle = mix(colour, pal.guardian!, 0.66);
      fan(ctx, k * g, y * tall, size * tall, -Math.PI / 2 + k * 0.4, rng);
    }
    ctx.fill(dome);
    ctx.save();
    ctx.clip(dome);
    for (let i = 0; i < 90; i++) {
      const [a, d] = [Math.PI * (1.04 + rng() * 0.92), 0.4 + rng() * 0.6];
      const [px, py, r] = [Math.cos(a) * g * d, Math.sin(a) * tall * 1.08 * d, (0.02 + rng() * 0.055) * tall];
      ctx.fillStyle = fade(rng() > 0.5 ? pal.sea2! : pal.sea4!, 0.12 + rng() * 0.18);
      ctx.beginPath();
      ctx.ellipse(px, py, r * 1.7, r, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = fade(pal.sea1!, 0.4);
    ctx.lineWidth = 2;
    ctx.stroke(dome);
    this.head = canvas;
    // Lights along her brow and cheeks, in curving rows.
    this.spots = [];
    for (const s of [-1, 1]) {
      for (let row = 0; row < 3; row++) {
        for (let i = 0; i < 11; i++) {
          const k = i / 10;
          this.spots.push({ x: s * g * (0.08 + k * (0.78 - row * 0.1)), y: -tall * (0.93 - row * 0.13 - k * k * (0.52 - row * 0.06)), r: tall * (0.02 - row * 0.003) * (1.15 - k * 0.5), k: k + row * 0.22 });
        }
      }
    }
  }

  /** Where she keeps things: in the sand to either side of her. `from` is where they were taken from. */
  den(from = 0): { x: number; y: number; low: number; wide: number } {
    return { x: this.x + (from < this.x ? -1 : 1) * this.g * 1.02, y: this.bottom - this.tall * 0.02, low: this.bottom - this.tall * 0.08, wide: this.g };
  }

  step(dt: number, awake: number, stir: number, towards: number | null): void {
    this.awake = ease(this.awake, awake, dt, awake > this.awake ? 5 : 0.8);
    this.stir = ease(this.stir, Math.max(stir, awake), dt, stir > this.stir ? 4 : 0.9);
    this.look = ease(this.look, towards === null ? 0 : clamp((towards - this.x) / (this.g * 2), -1, 1), dt, 3);
  }

  settle(awake: number, stir: number): void {
    this.awake = awake;
    this.stir = Math.max(stir, awake);
  }

  /** Slow in, slower out. */
  private breath(t: number): number {
    return Math.sin(t * 0.95 + Math.sin(t * 0.95) * 0.5) * (1 - this.awake);
  }

  draw(ctx: Ctx, t: number): void {
    const { x, base, g, tall, pal, awake } = this;
    const breath = this.breath(t);
    const light = mix(pal.glow!, pal.eye!, awake);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) this.resting(ctx, s, i, t, light);
    glow(ctx, x, base - tall * 0.8, g, light, 0.1 + breath * 0.045 + awake * 0.2);
    ctx.save();
    ctx.translate(x, base);
    ctx.scale(1 - breath * 0.008, 1 + breath * 0.035 + awake * 0.07);
    ctx.drawImage(this.head, -g * 1.2, -tall * 1.7, g * 2.4, tall * 1.7);
    ctx.globalCompositeOperation = "lighter";
    for (const p of this.spots) {
      const a = 0.24 + 0.4 * Math.max(0, Math.sin(t * 0.95 - p.k * 2.4)) + awake * 0.5;
      ctx.fillStyle = fade(light, a * 0.22);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = fade(light, a);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";
    this.eye(ctx, -1, this.stir);
    this.eye(ctx, 1, awake);
    ctx.restore();
    // The sand she has pulled over herself.
    ctx.fillStyle = mix(pal.sea4!, pal.sea3!, 0.3);
    ctx.beginPath();
    ctx.moveTo(-2, this.bottom + 400);
    for (let px = 0; px <= this.w + 24; px += 24) ctx.lineTo(px, this.bottom - tall * (0.14 + 0.05 * Math.sin(px * 0.011 + 1)));
    ctx.lineTo(this.w + 24, this.bottom + 400);
    ctx.fill();
  }

  private eye(ctx: Ctx, side: number, open: number): void {
    const { g, tall, pal } = this;
    const r = Math.min(g * 0.17, tall * 0.3);
    const [ex, ey] = [side * g * 0.4, -tall * 0.6];
    const o = clamp(open);
    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate(side * 0.12);
    // The heavy fold round it.
    ctx.fillStyle = mix(pal.guardian!, pal.sea2!, 0.22);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.42, r * (0.72 + o * 0.42), 0, 0, Math.PI * 2);
    ctx.fill();
    const almond = new Path2D();
    almond.moveTo(-r * 1.18, r * 0.12);
    almond.quadraticCurveTo(0, r * 0.12 - r * 1.75 * o, r * 1.18, r * 0.12);
    almond.quadraticCurveTo(0, r * 0.12 + r * 1.45 * Math.max(o, 0.24), -r * 1.18, r * 0.12);
    if (o > 0.03) {
      glow(ctx, 0, 0, r * 4.2, pal.eye!, 0.5 * o);
      ctx.save();
      ctx.clip(almond);
      ctx.fillStyle = mix(pal.eye!, pal.sea4!, 0.55);
      ctx.fillRect(-r * 1.3, -r * 1.3, r * 2.6, r * 2.6);
      const ix = this.look * r * 0.4;
      const iris = ctx.createRadialGradient(ix, -r * 0.05, r * 0.1, ix, 0, r * 0.95);
      iris.addColorStop(0, pal.lamp!);
      iris.addColorStop(0.35, pal.coral2!);
      iris.addColorStop(0.75, pal.eye!);
      iris.addColorStop(1, mix(pal.eye!, pal.sea4!, 0.7));
      ctx.fillStyle = iris;
      ctx.beginPath();
      ctx.arc(ix, 0, r * 0.92, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = fade(pal.sea4!, 0.3);
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(ix + Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42);
        ctx.lineTo(ix + Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86);
        ctx.stroke();
      }
      ctx.fillStyle = pal.sea4!;
      ctx.beginPath();
      ctx.roundRect(ix - r * 0.52, -r * 0.14, r * 1.04, r * 0.3, r * 0.15);
      ctx.fill();
      ctx.fillStyle = fade(pal.foam!, 0.9);
      ctx.beginPath();
      ctx.arc(ix - r * 0.34, -r * 0.38, r * 0.11, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.strokeStyle = o > 0.03 ? mix(pal.sea4!, pal.eye!, 0.35) : fade(pal.glow!, 0.62);
    ctx.lineWidth = Math.max(1.6, r * 0.08);
    if (o > 0.03) ctx.stroke(almond);
    else {
      // Shut: one long line, with the small folds of deep sleep under it.
      ctx.beginPath();
      ctx.moveTo(-r * 1.18, r * 0.02);
      ctx.quadraticCurveTo(0, r * 0.62, r * 1.18, r * 0.02);
      ctx.stroke();
      ctx.strokeStyle = fade(pal.glow!, 0.24);
      ctx.beginPath();
      ctx.moveTo(-r * 0.8, r * 0.42);
      ctx.quadraticCurveTo(0, r * 0.86, r * 0.8, r * 0.42);
      ctx.moveTo(-r * 1.1, -r * 0.34);
      ctx.quadraticCurveTo(0, -r * 0.66, r * 1.1, -r * 0.34);
      ctx.stroke();
    }
    ctx.restore();
  }

  private resting(ctx: Ctx, side: number, i: number, t: number, light: string): void {
    const { x, g, tall, bottom } = this;
    const sway = Math.sin(t * 0.5 + i * 1.7 + side) * tall * 0.035;
    const from: [number, number] = [x + side * g * 0.7, bottom - tall * 0.12];
    const to: [number, number] = [x + side * g * (1.22 + i * 0.3), bottom - tall * (0.2 + (i % 2) * 0.3) + sway];
    arm(ctx, this.pal, from, [x + side * g * (0.92 + i * 0.12), bottom - tall * (0.75 - i * 0.12)], to, tall * (0.2 - i * 0.03), side * (1.9 + i * 0.5), light, 0.5 + this.awake * 0.5);
  }

  /** An arm coming up for something. `k` is how far it has got, and it holds on when it arrives. */
  reach(ctx: Ctx, at: { x: number; y: number }, k: number, t: number): void {
    if (k <= 0.01) return;
    const { x, g, tall, bottom, pal } = this;
    const side = at.x < x ? -1 : 1;
    const from: [number, number] = [x + side * g * 0.84, bottom + tall * 0.12];
    const tip: [number, number] = [from[0] + (at.x - from[0]) * k + Math.sin(t * 5) * 5 * (1 - k), from[1] + (at.y - from[1]) * k];
    const bend: [number, number] = [from[0] + (at.x - from[0]) * 0.5 + side * g * 0.44 * (0.4 + k * 0.6), from[1] + (at.y - from[1]) * k * 0.5];
    arm(ctx, pal, from, bend, tip, tall * 0.36, -side * 2.9, pal.eye!, 1);
  }
}
