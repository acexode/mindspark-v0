import { fade } from "../../stage/paint";
import type { Ctx, Palette } from "../../stage/types";

interface Drop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  /** Missing for a bubble; a spark's colour otherwise. */
  colour?: string;
}

const MOST = 260;

/** Air going up, and the sparks a bronze gives off when it moves. */
export class Bubbles {
  private drops: Drop[] = [];

  constructor(private pal: Palette) {}

  trail(x: number, y: number, dt: number, perSecond: number, s: number): void {
    const n = Math.floor(dt * perSecond + Math.random());
    for (let i = 0; i < n && this.drops.length < MOST; i++) this.drops.push({ x: x + (Math.random() - 0.5) * 16 * s, y: y + (Math.random() - 0.5) * 10 * s, vx: (Math.random() - 0.5) * 14, vy: -(34 + Math.random() * 46), r: (1.1 + Math.random() ** 2 * 4) * s, life: 4 });
  }

  burst(x: number, y: number, n: number, speed: number, colour: string): void {
    for (let i = 0; i < n && this.drops.length < MOST; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
      const v = speed * (0.3 + Math.random() * 0.8);
      this.drops.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 1 + Math.random() * 1.6, life: 0.7 + Math.random() * 0.8, colour });
    }
  }

  step(dt: number, surface: number): void {
    this.drops = this.drops.filter((d) => {
      d.life -= dt;
      d.x += (d.vx + (d.colour ? 0 : Math.sin(d.life * 7 + d.r) * 12)) * dt;
      d.y += d.vy * dt;
      if (d.colour) {
        d.vx *= 1 - 1.8 * dt;
        d.vy = d.vy * (1 - 1.8 * dt) + 30 * dt;
      }
      return d.life > 0 && (Boolean(d.colour) || d.y > surface + 2);
    });
  }

  draw(ctx: Ctx): void {
    ctx.lineWidth = 1.1;
    for (const d of this.drops) {
      if (d.colour) {
        ctx.fillStyle = fade(d.colour, Math.min(1, d.life * 1.6));
        ctx.fillRect(d.x - d.r / 2, d.y - d.r / 2, d.r, d.r);
        continue;
      }
      const a = Math.min(1, d.life);
      ctx.strokeStyle = fade(this.pal.foam!, 0.66 * a);
      ctx.fillStyle = fade(this.pal.foam!, 0.12 * a);
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
}
