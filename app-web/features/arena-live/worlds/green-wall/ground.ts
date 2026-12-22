import { AROUND, hexId, hexOf, middle, type HexId } from "@/lib/domain/arena-live/worlds/hex";
import { fade, makeCanvas, mix, noise2, teamColour } from "../../stage/paint";
import type { Ctx, Palette } from "../../stage/types";
import type { Camera } from "./camera";
import type { Earth } from "./earth";
import { hexagon, loops, shrink, trace } from "./outline";
import type { Relief } from "./relief";
import { castShade, KINDS, type Sprite } from "./trees";

/** What the scene is showing on one patch, which can lag a little behind the game while a storm crosses. */
export interface Shown {
  id: HexId;
  ground: "sand" | "rock" | "water";
  home?: number;
  team?: number;
  hurt: boolean;
  /** 0 to 1 as its trees come up. */
  grow: number;
}

export interface Tree {
  id: HexId;
  x: number;
  y: number;
  h: number;
  /** Height in units of ground. */
  tall: number;
  kind: number;
  team: number;
  /** When it comes up within its patch's growth, 0 to 0.4. */
  late: number;
  bent: boolean;
}

/** Where the trees stand: a few to a patch, and more where two patches of the same village meet, so land joined up closes into forest. */
export function plantTrees(shown: ReadonlyMap<HexId, Shown>, relief: Relief): Tree[] {
  const out: Tree[] = [];
  const add = (t: Shown, x: number, y: number, n: number, tall: number) =>
    out.push({ id: t.id, x, y, h: relief.height(x, y), tall: tall * (0.86 + noise2(x * 3, y * 7) * 0.28), kind: Math.floor(noise2(y, x + n) * KINDS) % KINDS, team: t.team!, late: noise2(x, y) * 0.4, bent: t.hurt && noise2(y * 2, x) > 0.3 });
  for (const t of shown.values()) {
    if (t.team === undefined) continue;
    const m = middle(t.id);
    const { q, r } = hexOf(t.id);
    const pond = t.ground === "water";
    if (t.home === undefined) {
      const turn = noise2(q, r) * 2;
      const n = pond ? 5 : 3;
      for (let i = 0; i < n; i++) {
        const a = turn + (i / n) * Math.PI * 2;
        const far = pond ? 0.84 : 0.4;
        // Nothing tall in front of the water, or it could not be seen.
        if (pond && Math.sin(a) > 0.35) continue;
        add(t, m.x + Math.cos(a) * far, m.y + Math.sin(a) * far * 0.9, i, pond ? 0.62 : 0.76);
      }
    }
    AROUND.slice(0, 3).forEach(([dq, dr], i) => {
      const n = shown.get(hexId(q + dq, r + dr));
      if (!n || n.team !== t.team || n.grow < 1 || t.grow < 1 || (pond && n.ground === "water")) return;
      const o = middle(n.id);
      const nudge = (noise2(q + i, r) - 0.5) * 0.3;
      add(t.home === undefined ? t : n, (m.x + o.x) / 2 + nudge, (m.y + o.y) / 2 + nudge, i + 5, t.home !== undefined || n.home !== undefined ? 0.54 : 0.7);
    });
  }
  return out.sort((a, b) => a.y - b.y);
}

/** Everything flat, put together once and kept until something is planted or lost. */
export class Ground {
  readonly canvas: HTMLCanvasElement;
  private ctx: Ctx;

  constructor(private w: number, private h: number, scale: number, private cam: Camera, private relief: Relief, private earth: Earth, private pal: Palette) {
    ({ canvas: this.canvas, ctx: this.ctx } = makeCanvas(w, h, scale));
  }

  repaint(shown: ReadonlyMap<HexId, Shown>, trees: readonly Tree[], sprites: Sprite[][], villages: Sprite[], mine: number): void {
    const { ctx, cam } = this;
    ctx.drawImage(this.earth.bare, 0, 0, this.w, this.h);
    this.seams(shown);
    const teams = [...new Set([...shown.values()].flatMap((t) => (t.team === undefined ? [] : [t.team])))].sort((a, b) => Number(a === mine) - Number(b === mine));
    for (const team of teams) {
      const ids = new Set([...shown.values()].filter((t) => t.team === team && t.grow >= 1).map((t) => t.id));
      if (ids.size > 0) this.country(loops(ids), team, team === mine);
    }
    for (const t of shown.values()) if (t.hurt && t.grow >= 1) this.scar(t.id);
    for (const t of shown.values()) {
      if (t.home === undefined) continue;
      const m = middle(t.id);
      const p = cam.at(m.x, m.y, this.relief.height(m.x, m.y));
      castShade(ctx, villages[t.home]!, p.x, p.y, p.s);
    }
    for (const t of trees) {
      if (shown.get(t.id)!.grow < 1) continue;
      const p = cam.at(t.x, t.y, t.h);
      castShade(ctx, sprites[t.team]![t.kind]!, p.x, p.y, t.tall * p.s * 0.92);
    }
  }

  /** Faint lines between bare patches: enough to aim by. */
  private seams(shown: ReadonlyMap<HexId, Shown>): void {
    const { ctx, pal } = this;
    ctx.beginPath();
    for (const t of shown.values()) if (t.ground !== "rock") hexagon(ctx, t.id, 0.94, this.cam, this.relief);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = fade(pal.shade!, 0.2);
    ctx.stroke();
  }

  /** One village's land: turf with a cut edge of soil under it, tinted and bordered in its colour. */
  private country(edges: ReturnType<typeof loops>, team: number, mine: boolean): void {
    const { ctx, pal, cam, relief } = this;
    const colour = teamColour(pal, team);
    const path = (by: number) => {
      ctx.beginPath();
      for (const l of edges) trace(ctx, shrink(l, by), cam, relief);
    };
    const thick = Math.max(3, cam.unit * 0.12);
    ctx.save();
    ctx.translate(thick * 0.5, thick * 1.5);
    path(0.03);
    ctx.fillStyle = fade(pal.shade!, 0.35);
    ctx.fill("evenodd");
    ctx.restore();
    for (let i = 4; i >= 1; i--) {
      ctx.save();
      ctx.translate(0, (thick * i) / 4);
      path(0.03);
      ctx.fillStyle = i > 2 ? mix(pal.soil!, pal.shade!, 0.5) : pal.soil!;
      ctx.fill("evenodd");
      ctx.restore();
    }
    ctx.save();
    path(0.03);
    ctx.clip("evenodd");
    ctx.drawImage(this.earth.green, 0, 0, this.w, this.h);
    ctx.fillStyle = fade(colour, 0.14);
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.restore();
    ctx.lineJoin = "round";
    const line = Math.max(2, cam.unit * (mine ? 0.085 : 0.06));
    path(0.1);
    ctx.lineWidth = line + Math.max(1.5, line * 0.7);
    ctx.strokeStyle = mine ? pal.paper! : fade(pal.shade!, 0.45);
    ctx.stroke();
    ctx.lineWidth = line;
    ctx.strokeStyle = colour;
    ctx.stroke();
  }

  /** Trampled: turf torn back to soil, with the prints of whoever did it. */
  private scar(id: HexId): void {
    const { ctx, pal, cam, relief } = this;
    const m = middle(id);
    ctx.save();
    ctx.beginPath();
    hexagon(ctx, id, 0.86, cam, relief);
    ctx.clip();
    ctx.fillStyle = fade(pal.sand3!, 0.66);
    ctx.fillRect(0, 0, this.w, this.h);
    for (let i = 0; i < 16; i++) {
      const a = noise2(m.x + i, m.y) * Math.PI * 2;
      const d = Math.sqrt(noise2(i, m.x)) * 0.8;
      const p = cam.at(m.x + Math.cos(a) * d, m.y + Math.sin(a) * d, relief.height(m.x, m.y));
      const r = p.s * (0.05 + noise2(i, 4) * 0.09);
      ctx.fillStyle = fade([pal.soil!, pal.sand4!, pal.sand1!][i % 3]!, 0.75);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r * 1.5, r * 0.7, noise2(i, 2) * 2, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 12; i++) {
      // Two sets of footprints, one after the other, across and back.
      const back = i > 5 ? 1 : 0;
      const k = i % 6;
      const p = cam.at(m.x - 0.6 + k * 0.24, m.y + 0.34 - k * 0.1 + (k % 2) * 0.16 - back * 0.42, relief.height(m.x, m.y));
      ctx.fillStyle = pal.shade!;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.s * 0.09, p.s * 0.05, -0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** A patch turning green from its middle outwards, before it joins the rest. */
  spread(ctx: Ctx, t: Shown): void {
    const k = Math.min(1, t.grow * 1.6);
    ctx.save();
    ctx.beginPath();
    hexagon(ctx, t.id, 0.96 * (1 - (1 - k) ** 3), this.cam, this.relief);
    ctx.save();
    ctx.translate(0, this.cam.unit * 0.09);
    ctx.fillStyle = this.pal.soil!;
    ctx.fill();
    ctx.restore();
    ctx.clip();
    ctx.drawImage(this.earth.green, 0, 0, this.w, this.h);
    ctx.fillStyle = fade(teamColour(this.pal, t.team!), 0.14 + (1 - t.grow) * 0.5);
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.restore();
  }
}
