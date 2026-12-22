import { inside, OUTLINE, project, RIVERS, type LonLat } from "@/lib/domain/arena/nigeria";
import { seededRng } from "@/lib/domain/utme/random";
import { fade, glow, makeCanvas, type Ctx, type ScenePalette } from "./builder";

export interface MapCity {
  id: string;
  lon: number;
  lat: number;
  /** 0 to 100. */
  light: number;
  open: boolean;
}

interface Dot {
  x: number;
  y: number;
  size: number;
  /** Its own faint glimmer, before any city near it is lit. */
  seed: number;
}

const DOTS = 3400;

/** Nigeria from above at night: thousands of small lights, dark until the cities near them are won back. */
export class MapPainter {
  private ctx: Ctx;
  private w = 0;
  private h = 0;
  private scale = 1;
  private land!: HTMLCanvasElement;
  private lights!: HTMLCanvasElement;
  private dots: Dot[] = [];
  private cities: MapCity[] = [];
  private grow = 0;
  private t = 0;
  private last = 0;
  private raf = 0;

  constructor(private canvas: HTMLCanvasElement, private pal: ScenePalette, private still: boolean) {
    this.ctx = canvas.getContext("2d")!;
    const rng = seededRng("nigeria-at-night");
    while (this.dots.length < DOTS) {
      const [lon, lat] = [2.6 + rng() * 12.1, 4.1 + rng() * 9.9];
      if (inside(lon, lat)) this.dots.push({ ...project(lon, lat), size: 0.5 + rng() ** 3 * 1.5, seed: rng() });
    }
    this.resize();
    if (!still) this.raf = requestAnimationFrame(this.loop);
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
  }

  /** Shows another subject's cities; their light grows in from nothing. */
  show(cities: MapCity[]): void {
    this.cities = cities;
    this.grow = this.still ? 1 : 0;
    this.bake();
    if (this.still) this.render();
  }

  resize(): void {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h || (w === this.w && h === this.h)) return;
    this.w = w;
    this.h = h;
    this.scale = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(w * this.scale);
    this.canvas.height = Math.round(h * this.scale);
    this.paintLand();
    this.bake();
    if (this.still) this.render();
  }

  /** A smooth line through the middles of the points' segments, so a coarse outline does not look cut with scissors. */
  private trace(ctx: Ctx, points: readonly LonLat[], closed = false): void {
    const at = points.map(([lon, lat]) => project(lon, lat)).map((p) => [p.x * this.w, p.y * this.h] as const);
    const mid = (i: number): [number, number] => {
      const [a, b] = [at[i % at.length]!, at[(i + 1) % at.length]!];
      return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    };
    ctx.beginPath();
    ctx.moveTo(...(closed ? mid(at.length - 1) : at[0]!));
    for (let i = closed ? 0 : 1; i < at.length - (closed ? 0 : 1); i++) ctx.quadraticCurveTo(...at[i]!, ...mid(i));
    if (closed) ctx.closePath();
    else ctx.lineTo(...at[at.length - 1]!);
  }

  private paintLand(): void {
    const { w, h, pal } = this;
    const { canvas, ctx } = makeCanvas(w, h, this.scale);
    this.land = canvas;
    this.trace(ctx, OUTLINE, true);
    ctx.shadowColor = fade(pal.sky3, 0.9);
    ctx.shadowBlur = 16 * this.scale;
    ctx.fillStyle = pal.mid;
    ctx.fill();
    ctx.shadowBlur = 0;
    const g = ctx.createLinearGradient(0, 0, w * 0.4, h);
    g.addColorStop(0, fade(pal.sky3, 0.6));
    g.addColorStop(1, fade(pal.sky2, 0.9));
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = fade(pal.bolt, 0.4);
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = fade(pal.sky1, 0.95);
    ctx.lineWidth = Math.max(2, w * 0.006);
    ctx.lineJoin = ctx.lineCap = "round";
    for (const river of RIVERS) {
      this.trace(ctx, river);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** The small lights, each as bright as the cities around it. */
  private bake(): void {
    if (!this.w) return;
    const { w, h, pal } = this;
    const { canvas, ctx } = makeCanvas(w, h, this.scale);
    this.lights = canvas;
    const lit = this.cities.filter((c) => c.light > 0).map((c) => ({ ...project(c.lon, c.lat), k: Math.min(1, c.light / 100) }));
    for (const d of this.dots) {
      let near = 0;
      for (const c of lit) {
        const dist = Math.hypot(d.x - c.x, (d.y - c.y) * (h / w));
        near += c.k * Math.exp(-((dist / (0.055 + 0.055 * c.k)) ** 2));
      }
      const alpha = Math.min(1, 0.1 + d.seed * 0.16 + near * (0.45 + d.seed * 0.9));
      ctx.fillStyle = fade(near > 0.12 ? (d.seed > 0.75 ? pal.light2 : d.seed < 0.25 ? pal.lamp : pal.light) : pal.bolt, alpha);
      const s = d.size * (1 + Math.min(0.7, near * 0.6));
      ctx.fillRect(d.x * w, d.y * h, s, s);
    }
    this.trace(ctx, OUTLINE, true);
    ctx.clip();
    ctx.globalCompositeOperation = "lighter";
    for (const c of lit) glow(ctx, c.x * w, c.y * h, w * (0.035 + 0.075 * c.k), pal.lamp, 0.3 + 0.35 * c.k);
  }

  private loop = (now: number): void => {
    this.raf = requestAnimationFrame(this.loop);
    if (now - this.last < 30) return;
    const dt = this.last ? Math.min(0.06, (now - this.last) / 1000) : 0;
    this.last = now;
    if (!this.w) return this.resize();
    this.t += dt;
    this.grow = Math.min(1, this.grow + dt / 1.5);
    this.render();
  };

  private render(): void {
    const { ctx, w, h, pal, scale } = this;
    if (!w) return;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(this.land, 0, 0, w, h);
    ctx.globalAlpha = 0.25 + 0.75 * (1 - (1 - this.grow) ** 2);
    ctx.drawImage(this.lights, 0, 0, w, h);
    ctx.globalAlpha = 1;
    const at = this.cities.filter((c) => c.open).map((c) => ({ ...c, x: project(c.lon, c.lat).x * w, y: project(c.lon, c.lat).y * h }));

    // Power lines: dashed while either end is dark, live once both cities are fully lit.
    for (let i = 1; i < at.length; i++) {
      const [a, b] = [at[i - 1]!, at[i]!];
      const live = a.light >= 100 && b.light >= 100;
      const [mx, my] = [(a.x + b.x) / 2 - (b.y - a.y) * 0.12, (a.y + b.y) / 2 + (b.x - a.x) * 0.12];
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(mx, my, b.x, b.y);
      ctx.setLineDash(live ? [] : [2, 6]);
      ctx.strokeStyle = fade(live ? pal.light : pal.bolt, live ? 0.85 : 0.32);
      ctx.lineWidth = live ? 1.8 : 1.1;
      ctx.stroke();
      ctx.setLineDash([]);
      if (live && !this.still) {
        const k = (this.t * 0.45 + i * 0.37) % 1;
        const x = (1 - k) ** 2 * a.x + 2 * (1 - k) * k * mx + k * k * b.x;
        const y = (1 - k) ** 2 * a.y + 2 * (1 - k) * k * my + k * k * b.y;
        glow(ctx, x, y, 9, pal.light2, 1);
      }
    }
    for (const [i, c] of at.entries()) {
      const pulse = this.still ? 0.5 : 0.5 + 0.5 * Math.sin(this.t * 2.2 + i);
      if (c.light >= 100) glow(ctx, c.x, c.y, 15 + pulse * 5, pal.light, 0.95);
      else if (c.light === 0) glow(ctx, c.x, c.y, 8 + pulse * 3, pal.eye, 0.35 + pulse * 0.2);
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.light >= 100 ? 4.2 : 3.6, 0, Math.PI * 2);
      ctx.fillStyle = c.light >= 100 ? pal.light2 : c.light > 0 ? pal.lamp : pal.eye;
      ctx.fill();
      if (c.light > 0 && c.light < 100) {
        ctx.beginPath();
        ctx.arc(c.x, c.y, 7.5, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * c.light * this.grow) / 100);
        ctx.strokeStyle = pal.light;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }
}
