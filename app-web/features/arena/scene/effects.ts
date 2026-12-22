import { fade, glow, makeCanvas, type Ctx, type ScenePalette } from "./builder";

/** The moving parts of a scene: the storm and its eyes, lightning, traffic, sparks and fireworks. */

export type Mood = "watching" | "pleased" | "hurt";

/* ----------------------------------------------------------------- storm */

export class Storm {
  private puffs: HTMLCanvasElement[];
  private seeds = Array.from({ length: 40 }, (_, i) => ({ x: ((i * 0.618) % 1), y: ((i * 0.377) % 1), s: 0.7 + ((i * 0.83) % 1) * 0.9, k: i % 3, d: 0.4 + ((i * 0.29) % 1) }));

  constructor(private pal: ScenePalette) {
    this.puffs = [0, 1, 2].map((k) => {
      const { canvas, ctx } = makeCanvas(256, 256);
      for (let i = 0; i < 26; i++) {
        const a = i * 2.4 + k;
        const r = 12 + ((i * 37) % 60);
        const x = 128 + Math.cos(a) * r * 1.05;
        const y = 128 + Math.sin(a) * r * 0.62;
        const size = 36 + ((i * 17) % 34);
        const g = ctx.createRadialGradient(x, y - size * 0.35, size * 0.1, x, y, size);
        g.addColorStop(0, fade(i % 3 === 0 ? pal.storm2 : pal.storm, i % 3 === 0 ? 0.62 : 0.55));
        g.addColorStop(1, fade(pal.storm, 0));
        ctx.fillStyle = g;
        ctx.fillRect(x - size, y - size, size * 2, size * 2);
      }
      return canvas;
    });
  }

  /** Covers everything right of `edge` (px), rolling forward a little as the threat grows. */
  draw(ctx: Ctx, w: number, gy: number, edge: number, amount: number, t: number, flash: number): void {
    if (amount < 0.01) return;
    ctx.save();
    const g = ctx.createLinearGradient(edge - w * 0.1, 0, edge + w * 0.16, 0);
    g.addColorStop(0, fade(this.pal.storm, 0));
    g.addColorStop(1, fade(this.pal.storm, 0.62 * amount));
    ctx.fillStyle = g;
    ctx.fillRect(edge - w * 0.1, 0, w * 1.2 - edge, gy + 2);
    const reach = Math.max(0.12 * w, w * 1.12 - edge);
    for (const s of this.seeds) {
      const drift = Math.sin(t * 0.18 * s.d + s.x * 9) * 0.05;
      const x = edge + (s.x + drift) * reach;
      const y = gy * (0.02 + s.y * 0.7) + Math.sin(t * 0.3 * s.d + s.y * 7) * 6;
      const size = gy * 0.72 * s.s;
      ctx.globalAlpha = amount * 0.85 * Math.min(1, (x - edge + size * 0.5) / (size * 0.8));
      if (ctx.globalAlpha > 0.01) ctx.drawImage(this.puffs[s.k]!, x - size / 2, y - size * 0.4, size, size * 0.8);
    }
    ctx.globalAlpha = 1;
    if (flash > 0) glow(ctx, edge + reach * 0.4, gy * 0.35, gy * 0.75, this.pal.bolt, 0.3 * flash * amount);
    ctx.restore();
  }

  /** Blackout itself: two eyes in the cloud, watching the edge of the light. */
  eyes(ctx: Ctx, w: number, gy: number, edge: number, amount: number, t: number, threat: number, mood: Mood): void {
    const room = w - edge;
    if (amount < 0.05 || room < 40) return;
    const size = Math.min(gy * 0.115, room * 0.13) * (1 + threat * 0.18);
    const cx = edge + room * 0.52 + Math.sin(t * 0.5) * 6 - threat * room * 0.07;
    const cy = gy * 0.4 + Math.sin(t * 0.8) * 5;
    const cycle = t % 5.2;
    const blink = cycle > 5 ? 0.12 : 1;
    const open = (mood === "hurt" ? 0.28 : mood === "pleased" ? 0.55 : 0.8) * blink;
    ctx.save();
    ctx.globalAlpha = Math.min(1, amount);
    for (const side of [-1, 1]) {
      const x = cx + side * size * 1.35;
      glow(ctx, x, cy, size * 2.1, this.pal.eye, 0.42 + threat * 0.25);
      ctx.save();
      ctx.translate(x, cy);
      ctx.rotate(side * (mood === "hurt" ? -0.22 : 0.3));
      ctx.beginPath();
      ctx.moveTo(-size, 0);
      ctx.quadraticCurveTo(0, -size * open, size, 0);
      ctx.quadraticCurveTo(0, size * 0.72 * open, -size, 0);
      ctx.fillStyle = this.pal.eye;
      ctx.fill();
      ctx.clip();
      ctx.fillStyle = this.pal.sky1;
      ctx.beginPath();
      ctx.ellipse(-size * 0.22, 0, size * 0.15, size * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    if (mood === "pleased") {
      ctx.strokeStyle = this.pal.eye;
      ctx.lineWidth = Math.max(2, size * 0.12);
      ctx.lineJoin = "round";
      ctx.beginPath();
      for (let i = 0; i <= 8; i++) {
        const k = i / 8 - 0.5;
        ctx.lineTo(cx + k * size * 3.4, cy + size * (1.75 - k * k * 2.2) + (i % 2 ? size * 0.2 : 0));
      }
      ctx.stroke();
    }
    ctx.restore();
  }
}

/* ------------------------------------------------------------- lightning */

interface Bolt {
  points: Array<[number, number]>;
  twigs: Array<Array<[number, number]>>;
  life: number;
  colour: string;
}

function jag(ax: number, ay: number, bx: number, by: number, steps: number, wobble: number): Array<[number, number]> {
  const len = Math.hypot(bx - ax, by - ay) || 1;
  const [nx, ny] = [-(by - ay) / len, (bx - ax) / len];
  return Array.from({ length: steps + 1 }, (_, i) => {
    const k = i / steps;
    const off = i === 0 || i === steps ? 0 : (Math.random() - 0.5) * wobble;
    return [ax + (bx - ax) * k + nx * off, ay + (by - ay) * k + ny * off];
  });
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  colour: string;
  size: number;
}

/** Lightning, sparks and fireworks: short-lived things drawn on top of the city. */
export class Effects {
  private bolts: Bolt[] = [];
  private sparks: Spark[] = [];

  bolt(ax: number, ay: number, bx: number, by: number, colour: string): void {
    const points = jag(ax, ay, bx, by, 13, Math.hypot(bx - ax, by - ay) * 0.13);
    const twigs = [4, 7, 9].map((i) => {
      const [x, y] = points[i]!;
      return jag(x, y, x + (Math.random() - 0.5) * 130, y + 25 + Math.random() * 70, 5, 26);
    });
    this.bolts.push({ points, twigs, life: 1, colour });
  }

  burst(x: number, y: number, n: number, speed: number, colours: string[], size = 1.8): void {
    if (this.sparks.length > 900) return;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.25;
      const v = speed * (0.55 + Math.random() * 0.5);
      const max = 0.8 + Math.random() * 1;
      this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: max, max, colour: colours[i % colours.length]!, size });
    }
  }

  step(dt: number): void {
    this.bolts = this.bolts.filter((b) => (b.life -= dt * 2.4) > 0);
    this.sparks = this.sparks.filter((s) => {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 1 - 1.3 * dt;
      s.vy = s.vy * (1 - 1.3 * dt) + 60 * dt;
      return (s.life -= dt) > 0;
    });
  }

  draw(ctx: Ctx): void {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.lineJoin = "round";
    for (const b of this.bolts) {
      const line = (pts: Array<[number, number]>, width: number, alpha: number) => {
        ctx.strokeStyle = fade(b.colour, alpha * b.life);
        ctx.lineWidth = width;
        ctx.beginPath();
        pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.stroke();
      };
      line(b.points, 14, 0.12);
      line(b.points, 5, 0.4);
      line(b.points, 2, 1);
      for (const twig of b.twigs) line(twig, 1.3, 0.6);
    }
    for (const s of this.sparks) {
      const k = s.life / s.max;
      ctx.strokeStyle = fade(s.colour, Math.min(1, k * 1.5));
      ctx.lineWidth = s.size;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x - s.vx * 0.045, s.y - s.vy * 0.045);
      ctx.stroke();
    }
    ctx.restore();
  }
}

/* --------------------------------------------------------------- traffic */

interface Car {
  x: number;
  v: number;
  bus: boolean;
}

/** Cars and yellow buses on the road along the ground line. In the dark only their headlamps show. */
export class Traffic {
  private cars: Car[];

  constructor(private w: number, private u: number, private pal: ScenePalette) {
    const n = Math.min(16, Math.max(5, Math.round(w / 95)));
    this.cars = Array.from({ length: n }, (_, i) => ({ x: (i / n) * w, v: (i % 2 ? -1 : 1) * (22 + ((i * 13) % 26)), bus: i % 3 === 0 }));
  }

  step(dt: number): void {
    for (const c of this.cars) {
      c.x += c.v * dt;
      if (c.x > this.w + 30) c.x = -30;
      if (c.x < -30) c.x = this.w + 30;
    }
  }

  draw(ctx: Ctx, y: number, litAt: (x: number) => number): void {
    const s = Math.max(0.55, Math.min(1.15, this.u / 95));
    for (const c of this.cars) {
      const dir = Math.sign(c.v);
      const lit = litAt(c.x);
      const [len, tall] = c.bus ? [25 * s, 11 * s] : [16 * s, 6 * s];
      const cy = y + (dir > 0 ? 9 : 4) * s;
      ctx.fillStyle = c.bus ? this.pal.danfo : this.pal.sky3;
      ctx.globalAlpha = 0.18 + lit * 0.82;
      ctx.fillRect(c.x - len / 2, cy - tall, len, tall);
      if (c.bus) {
        ctx.fillStyle = this.pal.near;
        ctx.fillRect(c.x - len / 2, cy - tall * 0.42, len, tall * 0.13);
        ctx.fillRect(c.x - len * 0.4, cy - tall * 0.88, len * 0.8, tall * 0.28);
      }
      ctx.globalAlpha = 1;
      glow(ctx, c.x + (dir * len) / 2 + dir * 4 * s, cy - 2 * s, 11 * s, this.pal.light2, 0.75);
      ctx.fillStyle = this.pal.eye;
      ctx.fillRect(c.x - (dir * len) / 2 - 1, cy - 3 * s, 2, 2 * s);
    }
  }
}
