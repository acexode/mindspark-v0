import type { Wind } from "@/lib/domain/arena-live/worlds/green-wall";
import { ease, fade, noise2 } from "../../stage/paint";
import type { Ctx, Palette } from "../../stage/types";
import { billow } from "./billow";

/** The wind: dust that never quite stops, and every half minute a wall of sand from one side of the map to the other. */

const CROSSING_S = 5.5;
/** How wide the storm is, as a share of the picture. */
const BODY = 0.62;

/** The part of the picture that can be seen: a panel at the side hides the rest. */
interface Seen {
  w: number;
  h: number;
}

interface Mote {
  x: number;
  y: number;
  long: number;
  fast: number;
  pale: number;
}

export class Weather {
  private puffs: HTMLCanvasElement[];
  private motes: Mote[];
  private t = 0;
  private from: Wind = "west";
  /** 0 to 1 while a storm waits at the edge; the crossing then runs from 0 to 1. */
  private waiting = 0;
  private crossing: number | null = null;
  /** How hard the wind blows, 0 to 1, and which way: trees lean with it. */
  gust = 0;

  constructor(private pal: Palette, private f: Seen, small: boolean) {
    this.puffs = [0, 1, 2, 3].map((k) => billow(pal, k));
    this.motes = Array.from({ length: small ? 34 : 70 }, (_, i) => ({ x: noise2(i, 1), y: noise2(i, 2), long: 14 + noise2(i, 3) * 46, fast: 0.05 + noise2(i, 4) * 0.12, pale: 0.12 + noise2(i, 5) * 0.34 }));
  }

  fit(f: Seen): void {
    this.f = f;
  }

  warn(from: Wind, share: number): void {
    this.from = from;
    this.waiting = Math.max(0.02, share);
  }

  calm(): void {
    this.waiting = 0;
  }

  strike(from: Wind): void {
    this.from = from;
    this.waiting = 0;
    this.crossing = 0;
  }

  get blowing(): boolean {
    return this.crossing !== null;
  }

  step(dt: number): void {
    this.t += dt;
    const way = this.from === "west" ? 1 : -1;
    const hard = this.crossing !== null ? 1 : this.waiting > 0 ? 0.3 + this.waiting * 0.35 : 0;
    this.gust = ease(this.gust, hard * way, dt, 1.6);
    if (this.crossing !== null && (this.crossing += dt / CROSSING_S) >= 1) this.crossing = null;
    const push = (1 + Math.abs(this.gust) * 5) * dt * (this.gust < -0.08 ? -1 : 1);
    for (const m of this.motes) {
      m.x += m.fast * push;
      if (m.x > 1.1) m.x -= 1.2;
      else if (m.x < -0.1) m.x += 1.2;
    }
  }

  /** Where the storm has got to, in pixels across. */
  private get edge(): number | null {
    const { w } = this.f;
    const span = w * (1.24 + BODY);
    const gone = this.crossing !== null ? w * 0.08 + this.crossing * span : this.waiting > 0 ? w * (this.waiting * 0.12 - 0.04) : null;
    return gone === null ? null : this.from === "west" ? gone : w - gone;
  }

  /** The front of the storm has been over this spot. */
  passed(x: number): boolean {
    if (this.crossing === null) return true;
    return this.from === "west" ? x < this.edge! - this.f.w * 0.05 : x > this.edge! + this.f.w * 0.05;
  }

  dust(ctx: Ctx): void {
    const { w, h } = this.f;
    ctx.lineCap = "round";
    for (const m of this.motes) {
      const [x, y] = [m.x * w, h * (0.16 + m.y * 0.84) + Math.sin(this.t * 0.9 + m.y * 20) * 5];
      const long = m.long * (1 + Math.abs(this.gust) * 2.6);
      ctx.strokeStyle = fade(this.pal.dust!, 0.6 * m.pale * (1 + Math.abs(this.gust)));
      ctx.lineWidth = 1 + m.pale * 2.4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + long * 0.5, y - 3, x + long, y + 1);
      ctx.stroke();
    }
  }

  draw(ctx: Ctx, horizon: number): void {
    const { edge } = this;
    if (edge === null) return;
    const { w, h } = this.f;
    const { pal, t } = this;
    const way = this.from === "west" ? 1 : -1;
    const body = w * BODY;
    const tail = edge - way * body;
    // Everything the front has covered is lost in the dust, thinning towards the back.
    const g = ctx.createLinearGradient(edge, 0, tail, 0);
    g.addColorStop(0, fade(pal.sand3!, 0));
    g.addColorStop(0.05, fade(pal.sand3!, 0.86));
    g.addColorStop(0.45, fade(pal.sand2!, 0.7));
    g.addColorStop(1, fade(pal.sand1!, 0));
    ctx.fillStyle = g;
    ctx.fillRect(Math.min(edge, tail), 0, body, h);
    const rows = 7;
    for (let layer = 1; layer >= 0; layer--) {
      for (let j = 0; j < rows; j++) {
        const near = j / (rows - 1);
        const foot = horizon * 0.9 + (h * 1.04 - horizon * 0.9) * near;
        const size = (0.62 + near * 0.62) * Math.min(h * 0.42, w * 0.42) * (layer ? 1.2 : 1);
        for (let k = 3; k >= 0; k--) {
          const seed = j * 7 + k * 3 + layer * 31;
          // Each billow climbs and rolls over the front, again and again.
          const turn = (t * (0.16 + noise2(seed, 1) * 0.12) + noise2(seed, 2)) % 1;
          const up = (k * 0.26 + turn * 0.26) * size * (1.35 - near * 0.3);
          const back = (layer * 0.34 + k * 0.07 + noise2(seed, 3) * 0.12 + 0.3) * size;
          const x = edge - way * back + Math.sin(turn * Math.PI) * size * 0.07 * way;
          const swell = size * (0.8 + noise2(seed, 4) * 0.4);
          ctx.globalAlpha = 0.96 * Math.min(1, Math.sin(turn * Math.PI) * 1.5 + (k < 2 ? 0.55 : 0.1));
          ctx.save();
          ctx.translate(x, foot - up - size * 0.12);
          ctx.scale(way, 1);
          ctx.drawImage(this.puffs[seed % 4]!, -swell / 2, -swell / 2, swell, swell);
          ctx.restore();
        }
      }
    }
    ctx.globalAlpha = 1;
    // Sand torn along the ground ahead of it.
    ctx.lineCap = "round";
    for (let i = 0; i < 34; i++) {
      const y = horizon + (h - horizon) * noise2(i, 6);
      const run = (t * (0.7 + noise2(i, 7)) + noise2(i, 8)) % 1;
      const x = edge + way * (run * w * 0.13 - 24);
      ctx.strokeStyle = fade(i % 3 ? pal.dust! : pal.sand3!, (1 - run) * 0.7);
      ctx.lineWidth = 1.5 + noise2(i, 9) * 3;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + way * (26 + noise2(i, 3) * 60), y - 4 + noise2(i, 2) * 8);
      ctx.stroke();
    }
  }
}
