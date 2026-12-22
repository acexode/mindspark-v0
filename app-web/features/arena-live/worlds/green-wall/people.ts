import { middle, type HexId } from "@/lib/domain/arena-live/worlds/hex";
import type { LiveView } from "@/lib/domain/arena-live/live-view";
import { clamp, noise2 } from "../../stage/paint";
import type { Shown } from "./ground";

/** Everyone in the room is somewhere on the land: walking to what they are aiming at, planting, or gathered at home. */
export interface Planter {
  id: string;
  team: number;
  mine: boolean;
  x: number;
  y: number;
  toX: number;
  toY: number;
  at: HexId | null;
  stride: number;
  way: 1 | -1;
  dig: number;
  cheer: number;
  look: number;
}

const WALK = 2.6;

export class People {
  all: Planter[] = [];

  update(view: LiveView, homes: ReadonlyMap<number, HexId>, shown: ReadonlyMap<HexId, Shown>): void {
    const was = new Map(this.all.map((p) => [p.id, p]));
    const seat = new Map<number, number>();
    const fresh = this.all.length === 0;
    this.all = view.players
      .filter((p) => !p.away && p.team < view.teamCount)
      .map((p) => {
        const n = seat.get(p.team) ?? 0;
        seat.set(p.team, n + 1);
        const home = middle(homes.get(p.team)!);
        const old = was.get(p.id);
        const out = Math.hypot(home.x, home.y) || 1;
        // Newcomers walk in from the desert behind their village.
        const start = { x: home.x + (home.x / out) * 4 + n * 0.3, y: home.y + (home.y / out) * 1.5 };
        const planter: Planter = old && old.team === p.team ? old : { id: p.id, team: p.team, mine: p.id === view.me, x: old?.x ?? start.x, y: old?.y ?? start.y, toX: start.x, toY: start.y, at: null, stride: 0, way: 1, dig: 0, cheer: 0, look: n };
        planter.mine = p.id === view.me;
        const aim = view.status === "running" && p.choice && shown.has(p.choice) ? p.choice : planter.at;
        if (aim && view.status !== "lobby") this.send(planter, aim, shown.get(aim)?.ground === "water");
        else {
          planter.at = null;
          const ring = n < 9 ? 1.25 : n < 20 ? 1.6 : 1.95;
          const a = 0.5 + n * (n < 9 ? 0.52 : 0.4);
          planter.toX = home.x + Math.cos(a) * ring * 1.05;
          planter.toY = home.y + Math.sin(a) * ring * 0.72 + 0.1;
        }
        if (fresh && view.status !== "lobby") this.jump(planter);
        return planter;
      });
  }

  send(p: Planter, spot: HexId, water = false): void {
    const m = middle(spot);
    const a = noise2(p.look, p.team + 3) * Math.PI;
    p.at = spot;
    p.toX = m.x + (water ? 0.72 : 0.12 + Math.cos(a) * 0.36);
    p.toY = m.y + (water ? 0.42 : 0.24 + Math.sin(a) * 0.2);
  }

  /** Someone planted, trampled or mended here. */
  works(id: string, spot: HexId, water: boolean): void {
    const p = this.all.find((x) => x.id === id);
    if (!p) return;
    this.send(p, spot, water);
    p.dig = 1;
  }

  private jump(p: Planter): void {
    p.x = p.toX;
    p.y = p.toY;
  }

  step(dt: number, t: number, party: number | null): void {
    for (const p of this.all) {
      const [dx, dy] = [p.toX - p.x, p.toY - p.y];
      const far = Math.hypot(dx, dy);
      const go = Math.min(far, dt * (WALK + far * 0.9));
      if (far > 0.03) {
        p.x += (dx / far) * go;
        p.y += (dy / far) * go;
        p.stride = (p.stride + dt * 2.4) % 1;
        if (Math.abs(dx) > 0.05) p.way = dx > 0 ? 1 : -1;
      } else p.stride = 0;
      p.dig = Math.max(0, p.dig - dt * 0.9);
      p.cheer = party === p.team ? clamp(Math.sin(t * 7 + p.look * 1.7) * 0.5 + 0.6) : Math.max(0, p.cheer - dt);
    }
  }

  settle(party: number | null): void {
    for (const p of this.all) {
      this.jump(p);
      p.stride = 0;
      p.dig = 0;
      p.cheer = party === p.team ? 0.8 : 0;
    }
  }
}

interface Bird {
  a: number;
  far: number;
  high: number;
  fast: number;
}

/** Cattle egrets over the forest: none over bare sand, more as the land comes back. */
export class Birds {
  private all: Bird[] = Array.from({ length: 14 }, (_, i) => ({ a: noise2(i, 1) * 6.3, far: 1.2 + noise2(i, 2) * 3.4, high: 1.9 + noise2(i, 3) * 1.5, fast: 0.24 + noise2(i, 4) * 0.2 }));
  private t = 0;

  step(dt: number): void {
    this.t += dt;
    for (const b of this.all) b.a += b.fast * dt;
  }

  /** Where each bird is and how its wings are, for as many as this much green has brought back. */
  over(centres: ReadonlyArray<{ x: number; y: number; size: number }>): Array<{ x: number; y: number; h: number; wing: number; way: number }> {
    const out = [];
    for (const [i, b] of this.all.entries()) {
      const c = centres[i % Math.max(1, centres.length)];
      if (!c || c.size < 4 + i * 1.4) continue;
      out.push({ x: c.x + Math.cos(b.a) * b.far, y: c.y + Math.sin(b.a) * b.far * 0.7, h: b.high, wing: Math.sin(this.t * 7 + i * 2), way: -Math.sin(b.a) > 0 ? 1 : -1 });
    }
    return out;
  }
}
