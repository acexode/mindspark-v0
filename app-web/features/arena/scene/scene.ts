import { seededRng } from "@/lib/domain/utme/random";
import { Builder, fade, glow, makeCanvas, type Ctx, type ScenePalette } from "./builder";
import { buildCity } from "./cities";
import { Effects, Storm, Traffic, type Mood } from "./effects";

export interface SceneOptions {
  cityId: string;
  palette: ScenePalette;
  /** Two players: the dark side is the second player's colour, and there is no storm. */
  versus?: boolean;
  /** No movement: draws one finished frame each time something changes. */
  still?: boolean;
  /** Where the ground is, as a share of the height; the reflection fills what is below. */
  horizon?: number;
  /** Where the light's edge starts, 0 to 1. */
  front?: number;
  storm?: number;
  /** Left out where words sit in that corner of the sky. */
  moon?: boolean;
}

const FRAME_MS = 1000 / 40;

/**
 * One city at night. Everything left of the light's edge is lit; everything right of it belongs to Blackout (or to
 * the second player). The picture is painted once and only the lights, the storm and the traffic move, so it runs on
 * a laptop with no graphics card.
 */
export class CityScene {
  private ctx: Ctx;
  private w = 0;
  private h = 0;
  private gy = 0;
  private scale = 1;
  private base!: HTMLCanvasElement;
  private mirror!: { canvas: HTMLCanvasElement; ctx: Ctx };
  private city!: Builder;
  private traffic!: Traffic;
  private storm: Storm;
  private fx = new Effects();
  private front: number;
  private frontTo: number;
  private speed = 1.6;
  private stormNow: number;
  private stormTo: number;
  private threat = 0;
  private threatTo = 0;
  private mood: Mood = "watching";
  private moodUntil = 0;
  private flash = 0;
  private shake = 0;
  private party = 0;
  private nextRocket = 0;
  private t = 0;
  private last = 0;
  private raf = 0;

  constructor(private canvas: HTMLCanvasElement, private opts: SceneOptions) {
    this.ctx = canvas.getContext("2d")!;
    this.storm = new Storm(opts.palette);
    this.front = this.frontTo = opts.front ?? 0.5;
    this.stormNow = this.stormTo = opts.versus ? 0 : (opts.storm ?? 1);
    this.resize();
    if (!opts.still) this.raf = requestAnimationFrame(this.loop);
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
  }

  resize(): void {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h || (w === this.w && h === this.h)) return;
    this.w = w;
    this.h = h;
    this.gy = h * (this.opts.horizon ?? 0.46);
    this.scale = Math.min(1.5, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(w * this.scale);
    this.canvas.height = Math.round(h * this.scale);
    this.paint();
    this.settle();
    if (this.opts.still) this.render();
  }

  /** Moves the edge of the light. `slow` is for the storm rolling in or the city coming back. */
  setFront(front: number, slow = false): void {
    this.frontTo = front;
    this.speed = slow ? 0.75 : 1.6;
    this.changed();
  }

  setStorm(amount: number): void {
    this.stormTo = this.opts.versus ? 0 : amount;
    this.changed();
  }

  /** How close Blackout is to answering, 0 to 1. */
  setThreat(threat: number): void {
    this.threatTo = threat;
  }

  /** The student (or player one) won light: power runs down the line and hits the edge. */
  surge(amount: number): void {
    const x = this.frontTo * this.w;
    this.setMood("hurt", 1.6);
    if (this.opts.still) return;
    const { light, light2, bolt } = this.opts.palette;
    this.fx.bolt(-10, this.gy * 0.62, x, this.gy * 0.72, light);
    if (amount > 1) this.fx.bolt(-10, this.gy * 0.4, x, this.gy * 0.6, bolt);
    this.fx.burst(x, this.gy * 0.72, 26 + amount * 14, 170 + amount * 40, [light, light2], 2);
  }

  /** Blackout (or player two) won light: lightning on the edge of the city. */
  strike(amount: number): void {
    const x = this.frontTo * this.w;
    this.setMood("pleased", 1.9);
    if (this.opts.still) return;
    const { bolt, eye, rival, rival2 } = this.opts.palette;
    if (this.opts.versus) {
      this.fx.bolt(this.w + 10, this.gy * 0.62, x, this.gy * 0.72, rival);
      this.fx.burst(x, this.gy * 0.72, 26 + amount * 14, 170 + amount * 40, [rival, rival2], 2);
      return;
    }
    for (let i = 0; i < Math.min(3, amount + 1); i++) this.fx.bolt(x + this.w * (0.1 + i * 0.05), this.gy * 0.12, x - this.w * 0.03 * i, this.gy * 0.94, bolt);
    this.fx.burst(x, this.gy * 0.92, 24, 130, [bolt, eye], 1.8);
    this.flash = 1;
    this.shake = 0.35 + amount * 0.15;
  }

  /** The Inverter took the hit: the strike breaks on the edge and the lights stay on. */
  blocked(): void {
    if (this.opts.still) return;
    const { bolt, light2 } = this.opts.palette;
    const x = this.frontTo * this.w;
    this.fx.bolt(x + this.w * 0.12, this.gy * 0.12, x + 8, this.gy * 0.5, bolt);
    this.fx.burst(x + 6, this.gy * 0.5, 44, 230, [light2, bolt], 2.2);
    this.setMood("hurt", 1.2);
  }

  /** Power is back: the storm breaks up, every light comes on, and there are fireworks. */
  celebrate(): void {
    this.party = 9;
    this.setStorm(0);
    this.setFront(1.12);
  }

  private setMood(mood: Mood, seconds: number): void {
    this.mood = mood;
    this.moodUntil = this.t + seconds;
    this.changed();
  }

  private changed(): void {
    if (!this.opts.still) return;
    this.settle();
    this.render();
  }

  /** Puts every light where it should end up, with no fade: after a resize, and always when nothing moves. */
  private settle(): void {
    if (this.opts.still) {
      this.front = this.frontTo;
      this.stormNow = this.stormTo;
    }
    for (const p of this.city.pieces) p.level = p.at + p.jitter < this.front ? 1 : 0;
  }

  /** Everything that never moves, painted once per size. */
  private paint(): void {
    const { palette: pal, cityId, versus } = this.opts;
    const { w, gy } = this;
    const { canvas, ctx } = makeCanvas(w, gy + 2, this.scale);
    this.base = canvas;
    const sky = ctx.createLinearGradient(0, 0, 0, gy);
    sky.addColorStop(0, pal.sky1);
    sky.addColorStop(0.48, pal.sky2);
    sky.addColorStop(0.82, pal.sky3);
    sky.addColorStop(1, pal.sky4);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, gy + 2);
    const rng = seededRng(`city:${cityId}`);
    for (let i = 0; i < Math.round(w / 6); i++) {
      const y = rng() ** 1.6 * gy * 0.75;
      ctx.fillStyle = fade(pal.light2, (0.25 + rng() * 0.65) * (1 - y / gy));
      const s = rng() > 0.92 ? 1.9 : 1.05;
      ctx.fillRect(rng() * w, y, s, s);
    }
    // On a phone the scores fill that corner.
    if (this.opts.moon !== false && w >= 760) this.paintMoon(ctx);
    this.city = new Builder(ctx, w, gy, this.scale, rng, pal);
    buildCity(this.city, cityId);
    if (versus) this.city.tintRival();
    this.traffic = new Traffic(w, this.city.u, pal);
    this.mirror = makeCanvas(w / 2, gy / 2);
  }

  private paintMoon(ctx: Ctx): void {
    const { w, gy } = this;
    const pal = this.opts.palette;
    const mr = Math.min(26, gy * 0.07);
    glow(ctx, w * 0.14, gy * 0.22, mr * 4, pal.light2, 0.22);
    ctx.fillStyle = pal.light2;
    ctx.beginPath();
    ctx.arc(w * 0.14, gy * 0.22, mr, 0, Math.PI * 2);
    ctx.fill();
    for (const [dx, dy, r] of [[-0.35, -0.2, 0.24], [0.3, 0.32, 0.18], [0.22, -0.42, 0.13], [-0.18, 0.45, 0.11]] as const) {
      ctx.fillStyle = fade(pal.sky4, 0.16);
      ctx.beginPath();
      ctx.arc(w * 0.14 + dx * mr, gy * 0.22 + dy * mr, r * mr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private loop = (now: number): void => {
    this.raf = requestAnimationFrame(this.loop);
    if (now - this.last < FRAME_MS - 2) return;
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
    this.last = now;
    if (!this.w) return this.resize();
    this.step(dt);
    this.render();
  };

  private step(dt: number): void {
    this.t += dt;
    this.front += (this.frontTo - this.front) * Math.min(1, dt * this.speed);
    this.stormNow += (this.stormTo - this.stormNow) * Math.min(1, dt * 1.3);
    this.threat += (this.threatTo - this.threat) * Math.min(1, dt * 3);
    this.flash = Math.max(0, this.flash - dt * 2.2);
    this.shake = Math.max(0, this.shake - dt);
    if (this.t > this.moodUntil) this.mood = "watching";
    for (const p of this.city.pieces) {
      const to = p.at + p.jitter < this.front ? 1 : 0;
      p.level += (to - p.level) * Math.min(1, dt * 7);
    }
    this.traffic.step(dt);
    this.fx.step(dt);
    if (this.party > 0) {
      this.party -= dt;
      this.nextRocket -= dt;
      if (this.nextRocket <= 0) {
        this.nextRocket = 0.32 + Math.random() * 0.3;
        const { light, light2, rival, eye, danfo } = this.opts.palette;
        const sets = [[light, light2], [rival, light2], [eye, light], [danfo, light2]];
        this.fx.burst(this.w * (0.12 + Math.random() * 0.76), this.gy * (0.12 + Math.random() * 0.34), 54, 190, sets[Math.floor(Math.random() * sets.length)]!, 2);
      }
    }
  }

  private render(): void {
    const { ctx, w, h, gy, scale } = this;
    const { palette: pal, versus } = this.opts;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    if (this.shake > 0) ctx.translate((Math.random() - 0.5) * 9 * this.shake, (Math.random() - 0.5) * 7 * this.shake);
    ctx.drawImage(this.base, 0, 0, w, gy + 2);
    const edge = this.front * w;

    // The haze a lit city throws up into the sky.
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const haze = (from: number, to: number, colour: string) => {
      // Upright strips that thin out towards the edge, so the glow has no hard side.
      const strips = 24;
      const wide = (to - from) / strips;
      if (wide <= 0) return;
      const g = ctx.createLinearGradient(0, gy, 0, gy * 0.3);
      g.addColorStop(0, fade(colour, 0.3));
      g.addColorStop(1, fade(colour, 0));
      ctx.fillStyle = g;
      for (let i = 0; i < strips; i++) {
        const mid = from + wide * (i + 0.5);
        ctx.globalAlpha = Math.max(0, Math.min(1, Math.abs(mid - edge) / (w * 0.14)));
        const left = Math.round(from + wide * i);
        ctx.fillRect(left, gy * 0.3, Math.round(from + wide * (i + 1)) - left, gy * 0.7);
      }
      ctx.globalAlpha = 1;
    };
    haze(0, Math.min(w, edge), pal.lamp);
    if (versus) haze(Math.max(0, edge), w, pal.rival);
    ctx.restore();

    for (const p of this.city.pieces) {
      if (p.level > 0.02) {
        // Coming on or going off, a light stutters the way it does when the power is weak.
        const weak = p.level > 0.06 && p.level < 0.94 && !this.opts.still;
        ctx.globalAlpha = weak && Math.random() < 0.35 ? p.level * 0.35 : p.level;
        ctx.drawImage(p.lit, p.x, p.y, p.w, p.h);
      }
      if (p.rival && p.level < 0.98) {
        ctx.globalAlpha = 1 - p.level;
        ctx.drawImage(p.rival, p.x, p.y, p.w, p.h);
      }
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = pal.near;
    const road = Math.max(8, this.city.u * 0.16);
    ctx.fillRect(-10, gy, w + 20, road);
    this.traffic.draw(ctx, gy, (x) => (versus || x < edge ? 1 : 1 - this.stormNow));

    const lean = this.threat * w * 0.035;
    this.storm.draw(ctx, w, gy + road, edge - lean, this.stormNow, this.t, this.flash);
    this.storm.eyes(ctx, w, gy, edge, this.stormNow, this.t, this.threat, this.mood);
    if (versus || this.stormNow > 0.3) this.line(edge, versus ? pal.light2 : pal.bolt);
    this.fx.draw(ctx);
    this.reflect(gy + road, h);
  }

  /** The crackling line where the light and the dark meet. */
  private line(x: number, colour: string): void {
    if (x < 4 || x > this.w - 4) return;
    const { ctx, gy, t } = this;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    glow(ctx, x, gy * 0.82, gy * 0.24, colour, 0.35);
    for (const [width, alpha, wild] of [[7, 0.13, 7], [1.7, 0.75, 10]] as const) {
      ctx.strokeStyle = fade(colour, alpha);
      ctx.lineWidth = width;
      ctx.beginPath();
      for (let i = 0; i <= 16; i++) {
        const y = gy * (0.32 + (0.68 * i) / 16);
        const off = Math.sin(i * 2.3 + t * 11) * wild * 0.6 + Math.sin(i * 5.1 - t * 17) * wild * 0.4;
        ctx.lineTo(x + off * (i / 16), y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  /** The city upside down in the water (or a wet street), broken up by ripples. */
  private reflect(top: number, h: number): void {
    const { ctx, w, gy, mirror, t, scale } = this;
    if (h - top < 6) return;
    const { palette: pal } = this.opts;
    mirror.ctx.drawImage(this.canvas, 0, 0, w * scale, gy * scale, 0, 0, w / 2, gy / 2);
    ctx.fillStyle = pal.water;
    ctx.fillRect(-10, top, w + 20, h - top + 10);
    const depth = Math.min(h - top, gy);
    const strip = 5;
    for (let y = 0; y < depth; y += strip) {
      const k = y / depth;
      const src = (gy - (y + strip)) / 2;
      if (src < 0) break;
      ctx.globalAlpha = 0.52 * (1 - k) ** 1.25;
      const sway = Math.sin(y * 0.19 + t * 1.9) * (1.5 + k * 9) + Math.sin(y * 0.07 - t * 1.1) * (1 + k * 6);
      ctx.drawImage(mirror.canvas, 0, src, w / 2, strip / 2, sway, top + y, w, strip + 0.5);
    }
    ctx.globalAlpha = 1;
  }
}
