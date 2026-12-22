import { middle, type HexId } from "@/lib/domain/arena-live/worlds/hex";
import { clamp, mix, teamColour } from "../../stage/paint";
import type { Ctx, Frame, Palette } from "../../stage/types";
import type { Camera } from "./camera";
import type { Shown, Tree } from "./ground";
import { drawRock } from "./life";
import type { Planter } from "./people";
import type { Relief } from "./relief";
import { stand, type Sprite } from "./trees";
import { flag, person } from "./village";

/** Trees blown down: they tip over with the wind and are gone. */
export interface Falling {
  tree: Tree;
  life: number;
}

export interface Crowd {
  shown: ReadonlyMap<HexId, Shown>;
  homes: ReadonlyMap<number, HexId>;
  trees: readonly Tree[];
  falling: readonly Falling[];
  people: readonly Planter[];
  gust: number;
  t: number;
  mine: number;
  /** Villages and people are drawn larger while there is nothing else on the land. */
  big: number;
}

interface Thing {
  x: number;
  y: number;
  draw: () => void;
}

/**
 * Everything that stands up, drawn from the far side to the near so nearer things hide what is behind them. A fast
 * machine draws all of it every frame, and the whole forest sways. A slow one keeps the forest as a picture, and draws
 * only what moves with the few trees in front of it.
 */
export class Standing {
  constructor(private cam: Camera, private relief: Relief, private sprites: Sprite[][], private villages: Sprite[], private bare: HTMLCanvasElement, private f: Frame, private pal: Palette) {}

  all(ctx: Ctx, c: Crowd): void {
    this.paint([...this.fixed(ctx, c, true), ...this.moving(ctx, c)]);
  }

  /** The part that keeps still, for the picture. */
  still(ctx: Ctx, c: Crowd): void {
    this.paint(this.fixed(ctx, c, false));
  }

  /** What moves, over the picture. */
  live(ctx: Ctx, c: Crowd): void {
    const moving = this.moving(ctx, c);
    const front = this.fixed(ctx, c, false).filter((s) => moving.some((m) => s.y > m.y && s.y - m.y < 1.05 && Math.abs(s.x - m.x) < 0.75));
    this.paint([...moving, ...front]);
  }

  private paint(things: Thing[]): void {
    things.sort((a, b) => a.y - b.y);
    for (const thing of things) thing.draw();
  }

  private tree(ctx: Ctx, t: Tree, up: number, tip: number, c: Crowd): void {
    const p = this.cam.at(t.x, t.y, t.h);
    stand(ctx, this.sprites[t.team]![t.kind]!, p.x, p.y, t.tall * p.s, up, -tip - c.gust * 0.16 * Number(tip !== 0));
  }

  private fixed(ctx: Ctx, c: Crowd, sway: boolean): Thing[] {
    const out: Thing[] = [];
    const windy = Math.abs(c.gust);
    for (const t of c.trees) {
      if (c.shown.get(t.id)!.grow < 1) continue;
      const wind = sway ? Math.sin(c.t * (1.3 + windy * 5) + t.x * 1.7) * (0.02 + windy * 0.05) + c.gust * 0.16 : 0;
      out.push({ x: t.x, y: t.y, draw: () => this.tree(ctx, t, t.bent ? 0.72 : 1, wind + (t.bent ? 0.75 : 0), c) });
    }
    for (const t of c.shown.values()) {
      const m = middle(t.id);
      if (t.ground === "rock") out.push({ x: m.x, y: m.y + 0.05, draw: () => drawRock(ctx, t.id, this.bare, this.f, this.cam, this.relief) });
      if (t.home === undefined) continue;
      const p = this.cam.at(m.x, m.y, this.relief.height(m.x, m.y));
      out.push({ x: m.x, y: m.y, draw: () => stand(ctx, this.villages[t.home!]!, p.x, p.y, p.s * c.big) });
    }
    return out;
  }

  private moving(ctx: Ctx, c: Crowd): Thing[] {
    const { cam, relief, pal } = this;
    const out: Thing[] = [];
    for (const t of c.trees) {
      const { grow } = c.shown.get(t.id)!;
      if (grow >= 1) continue;
      const k = clamp((grow - t.late * 0.6) / 0.72);
      if (k <= 0) continue;
      // Up quickly, a little too far, and back.
      const up = k >= 1 ? 1 : 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;
      out.push({ x: t.x, y: t.y, draw: () => this.tree(ctx, t, up, 0, c) });
    }
    for (const { tree, life } of c.falling) out.push({ x: tree.x, y: tree.y, draw: () => this.tree(ctx, tree, life ** 0.5, Math.sign(c.gust || 1) * (1 - life) * 1.8, c) });
    for (const [team, id] of c.homes) {
      const m = middle(id);
      const p = cam.at(m.x, m.y, relief.height(m.x, m.y));
      out.push({ x: m.x, y: m.y - 0.5, draw: () => flag(ctx, p.x + p.s * 0.06, p.y - p.s * 0.2, p.s * c.big, teamColour(pal, team), c.t + team, pal, team === c.mine ? 2.1 : 1.7) });
    }
    const skins = [pal.skin1!, pal.skin2!, pal.skin3!];
    for (const who of c.people) {
      const p = cam.at(who.x, who.y, relief.height(who.x, who.y));
      const s = Math.max(12, p.s * 0.46 * c.big);
      const dig = who.dig > 0 ? Math.abs(Math.sin(who.dig * 9)) : 0;
      const cloth = who.mine ? teamColour(pal, who.team) : mix(teamColour(pal, who.team), pal.ink!, 0.12);
      out.push({ x: who.x, y: who.y + 0.12, draw: () => person(ctx, p.x, p.y, s, cloth, skins[who.look % 3]!, { stride: who.stride, way: who.way, dig, cheer: who.cheer }, pal) });
    }
    return out;
  }
}
