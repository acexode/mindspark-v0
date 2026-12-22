import { held, landFor, type GreenWallGame, type Patch } from "@/lib/domain/arena-live/worlds/green-wall";
import { hexOf, middle, type HexId } from "@/lib/domain/arena-live/worlds/hex";
import type { LiveView } from "@/lib/domain/arena-live/live-view";
import { noise2 } from "../../stage/paint";
import type { Shown } from "./ground";

/**
 * The land as it looks now. It follows the game, except that what a storm takes stays standing until the storm has
 * really reached it, and what is planted takes a moment to grow.
 */
export class Land {
  readonly shown = new Map<HexId, Shown>();
  readonly homes = new Map<number, HexId>();
  /** Patches the storm has taken but not yet reached. */
  readonly doomed = new Set<HexId>();
  tiles: Patch[] = [];
  key = "";

  /** Takes in a new view. Returns what changed: nothing, some patches, or a whole new land. */
  take(view: LiveView, at: { once: boolean; poster: boolean; storm: boolean }): "same" | "patches" | "land" {
    const game = view.game as GreenWallGame | null;
    const key = `${view.code}:${view.games}:${view.teamCount}`;
    const fresh = key !== this.key;
    this.key = key;
    this.tiles = game?.tiles ?? (fresh || !this.tiles.length ? landFor(view) : this.tiles);
    if (!game && at.poster) this.tiles = grown(this.tiles);
    if (fresh) {
      this.shown.clear();
      this.homes.clear();
      this.doomed.clear();
    }
    let changed = false;
    for (const t of this.tiles) {
      const was = this.shown.get(t.id);
      if (!was) {
        this.shown.set(t.id, { id: t.id, ground: t.ground, home: t.home, team: t.team, hurt: Boolean(t.hurt), grow: 1 });
        if (t.home !== undefined) this.homes.set(t.home, t.id);
        continue;
      }
      if (was.team === t.team && was.hurt === Boolean(t.hurt)) continue;
      if (t.team === undefined && at.storm) {
        this.doomed.add(t.id);
        continue;
      }
      if (was.team !== t.team) was.grow = at.once ? 1 : 0;
      this.doomed.delete(t.id);
      was.team = t.team;
      was.hurt = Boolean(t.hurt);
      changed = true;
    }
    return fresh ? "land" : changed ? "patches" : "same";
  }

  /** The storm has reached a patch. */
  lose(id: HexId): void {
    this.doomed.delete(id);
    const t = this.shown.get(id)!;
    t.team = undefined;
    t.hurt = false;
    t.grow = 1;
  }

  /** Moves growing patches on. True when one has finished and belongs with the rest. */
  grow(dt: number): boolean {
    let done = false;
    for (const t of this.shown.values()) {
      if (t.grow >= 1) continue;
      t.grow = Math.min(1, t.grow + dt / 1.15);
      done ||= t.grow >= 1;
    }
    return done;
  }

  /** Puts everything where it ends up. True when that changed anything. */
  settle(): boolean {
    const late = this.doomed.size > 0 || [...this.shown.values()].some((t) => t.grow < 1);
    for (const t of this.shown.values()) t.grow = 1;
    for (const id of [...this.doomed]) this.lose(id);
    return late;
  }

  /** What each village is seen to hold, so the skyline falls when the storm does and not before. */
  score(team: number): number {
    return held([...this.shown.values()], team);
  }

  /** The middle of each village's country, for birds. */
  hearts(teams: number): Array<{ x: number; y: number; size: number }> {
    return Array.from({ length: teams }, (_, team) => {
      const own = [...this.shown.values()].filter((t) => t.team === team).map((t) => middle(t.id));
      const n = Math.max(1, own.length);
      return { x: own.reduce((s, m) => s + m.x, 0) / n, y: own.reduce((s, m) => s + m.y, 0) / n, size: own.length };
    });
  }
}

/** For a poster with no game behind it: the land as it might be near the end of a good day. */
function grown(tiles: readonly Patch[]): Patch[] {
  const homes = tiles.filter((t) => t.home !== undefined);
  return tiles.map((t) => {
    if (t.ground === "rock" || t.home !== undefined) return t;
    const m = middle(t.id);
    const near = homes.map((h) => ({ team: h.home!, d: Math.hypot(middle(h.id).x - m.x, middle(h.id).y - m.y) })).sort((a, b) => a.d - b.d)[0]!;
    const { q, r } = hexOf(t.id);
    return near.d + noise2(q, r) * 1.6 < 4.3 ? { ...t, team: near.team } : t;
  });
}
