import type { Bronze, BronzesGame, Dive, PieceId } from "@/lib/domain/arena-live/worlds/bronzes";
import type { LiveEvent } from "@/lib/domain/arena-live/types";
import type { LiveView } from "@/lib/domain/arena-live/live-view";
import { clamp, ease } from "../../stage/paint";
import { lineX, netAt, shelfX, shelfY, depthY, type Layout } from "./layout";

/** What a crew is acting out. The rules have already moved on; the scene catches up one thing at a time. */
type Kind = "lift" | "taken" | "stirs" | "home" | "move";
const LASTS: Record<Kind, number> = { lift: 2.1, taken: 4.4, stirs: 2.8, home: 2.9, move: 1.1 };

interface Act {
  kind: Kind;
  t: number;
  spot: PieceId[];
}

const NOTHING: Dive = { depth: 1, net: [], home: [], finds: [] };

/** Out fast and in gently. */
export const smooth = (k: number): number => clamp(k) ** 2 * (3 - 2 * clamp(k));

/** One crew as it is shown: where they float, what hangs in the net, and what is happening to them. */
export class Crew {
  depth = 1;
  net: Bronze[] = [];
  home: Bronze[] = [];
  finds: PieceId[] = [];
  people = 1;
  /** The player's place among them, or -1. */
  mine = -1;
  effort = 0;
  flare = 0;
  /** How much of a new find has come out of the sand. */
  fresh = 1;
  private to: Dive = NOTHING;
  private queue: Act[] = [];

  constructor(readonly team: number) {}

  take(view: LiveView): void {
    const crew = view.players.filter((p) => p.team === this.team && !p.away);
    this.people = Math.max(1, crew.length);
    this.mine = crew.findIndex((p) => p.id === view.me);
    this.to = (view.game as BronzesGame | null)?.dives[this.team] ?? NOTHING;
  }

  /** Straight to how things stand. */
  settle(): void {
    this.queue = [];
    this.depth = this.to.depth;
    this.catchUp();
    this.fresh = 1;
    this.flare = 0;
  }

  private catchUp(): void {
    this.net = this.to.net;
    this.home = this.to.home;
    this.finds = this.to.finds;
  }

  event(e: LiveEvent): void {
    const kind = e.kind === "deeper" ? "move" : (e.kind as Kind);
    if (kind in LASTS) this.queue.push({ kind, t: 0, spot: (e.spot?.split(" ") ?? []) as PieceId[] });
  }

  get act(): Act | undefined {
    return this.queue[0];
  }

  /** How far through the current act, 0 to 1; 0 when it is something else. */
  part(kind: Kind): number {
    const a = this.act;
    return a?.kind === kind ? clamp(a.t / LASTS[kind]) : 0;
  }

  /** Returns what has just finished, for the splash or the sparks that end it. */
  step(dt: number): Kind | null {
    this.flare = Math.max(0, this.flare - dt * 0.55);
    this.fresh = Math.min(1, this.fresh + dt * 0.9);
    const a = this.act;
    const going = !a || a.kind === "move" || (a.kind === "home" && a.t > 0.9);
    const was = this.depth;
    if (going) this.depth = ease(this.depth, this.to.depth, dt, 1.9);
    const speed = dt > 0 ? Math.abs(this.depth - was) / dt : 0;
    this.effort = ease(this.effort, clamp(speed * 2 + (this.part("lift") > 0 ? 0.5 : 0) + (this.part("taken") > 0 ? 1 : 0)), dt, 4);
    if (!a) {
      this.catchUp();
      return null;
    }
    a.t += dt;
    // The guardian has it once her arm closes; until then it is still in the net.
    if (a.t < LASTS[a.kind]) return null;
    this.queue.shift();
    if (a.kind === "lift") {
      const piece = this.to.net.at(-1) ?? this.to.home.at(-1);
      if (piece) this.net = [...this.net, piece];
      this.finds = this.to.finds;
      this.fresh = 0;
    } else if (a.kind === "taken") this.net = [];
    else if (a.kind === "home") {
      this.home = this.to.home;
      this.net = [];
      this.flare = 1;
    }
    return a.kind;
  }

  /** Where the lead diver is. */
  at(l: Layout, t: number): { x: number; y: number } {
    const k = this.part("taken");
    const shake = k > 0 && k < 0.7 ? Math.sin(t * 31) * 3 * l.s : 0;
    return { x: lineX(l, this.team) + Math.sin(t * 0.6 + this.team * 2) * 3 * l.s + shake, y: depthY(l, this.depth) + Math.sin(t * 0.9 + this.team) * 4 * l.s };
  }

  /** Where the net is: at their side, on its way up, or going down in her grip. */
  netPos(l: Layout, t: number, den: { x: number; y: number }): { x: number; y: number } {
    const at = netAt(l, this.team, this.depth);
    const p = { x: at.x + Math.sin(t * 0.7 + this.team) * 3 * l.s, y: at.y + Math.sin(t * 0.8 + this.team * 1.4) * 3 * l.s };
    const up = this.part("home");
    if (up > 0) {
      const k = smooth((up - 0.1) / 0.9);
      return { x: p.x + (lineX(l, this.team) + 26 * l.boat - p.x) * k + Math.sin(t * 3) * 5 * l.s * (1 - k), y: p.y + (l.surface - 14 * l.boat - p.y) * k };
    }
    const down = this.part("taken");
    if (down > 0.46) {
      const k = smooth((down - 0.46) / 0.54);
      return { x: p.x + (den.x - p.x) * k, y: p.y + (den.y - p.y) * k ** 1.3 };
    }
    return p;
  }

  /** The bronze on its way from the shelf to the net, if there is one. */
  flying(l: Layout, net: { x: number; y: number }): { id: PieceId; x: number; y: number; k: number } | null {
    const part = this.part("lift");
    const id = this.act?.spot[0];
    if (part <= 0 || !id) return null;
    const k = smooth((part - 0.26) / 0.62);
    const [x0, y0] = [shelfX(l, this.team), shelfY(l, this.depth)];
    return { id, x: x0 + (net.x - x0) * k, y: y0 + (net.y + 10 * l.s - y0) * k - Math.sin(k * Math.PI) * l.step * 0.42, k };
  }
}
