import type { LiveView } from "@/lib/domain/arena-live/live-view";
import { targetOf, UNPOSTED, type Report } from "@/lib/domain/arena-live/worlds/sky-cities";
import { ease, fade, glow, mix, noise2 } from "../../stage/paint";
import type { Ctx, Palette } from "../../stage/types";
import { BUBBLE, type Point } from "./light";

/** One player's small ship. It goes where they are posted, so a crew can see its own plan in the sky. */
export interface Craft {
  id: string;
  team: number;
  mine: boolean;
  /** Unknown for a rival until the round is settled. */
  post: string | undefined;
  /** Its place among those with the same post, and how many there are. */
  i: number;
  of: number;
  x: number;
  y: number;
  angle: number;
  placed: boolean;
}

export interface Berth {
  x: number;
  y: number;
  s: number;
  mast: Point;
}

/** Everyone's craft and its post: our own plan as it is made, and everyone's while a round is played (`played`). */
export function muster(view: LiveView, played: Report | null, were: Craft[]): Craft[] {
  const done = new Map(played?.posts.map((p) => [p.id, p.post]));
  const was = new Map(were.map((c) => [c.id, c]));
  const plan = (p: LiveView["players"][number]) => (p.team === view.myTeam ? (p.choice ?? UNPOSTED) : undefined);
  const people = view.players.filter((p) => !p.away).map((p) => ({ ...p, post: view.game === null ? undefined : (done.get(p.id) ?? plan(p)) }));
  return people.map((p) => {
    const same = people.filter((q) => q.team === p.team && q.post === p.post);
    return { x: 0, y: 0, angle: -Math.PI / 2, placed: false, ...was.get(p.id), id: p.id, team: p.team, mine: p.id === view.me, post: p.post, i: same.indexOf(p), of: same.length };
  });
}

/** Where a craft should be now, and which way it should point. */
function berth(c: Craft, home: Berth, cities: Berth[], t: number): { x: number; y: number; angle: number } {
  const { s } = home;
  const target = targetOf(c.post);
  const rival = target === null ? undefined : cities[target];
  if (rival) {
    // In file along the line of fire, beyond the mast.
    const aim = Math.atan2(rival.y - 50 * rival.s - home.mast.y, rival.x - home.mast.x);
    const [row, side] = [Math.floor(c.i / 2), c.of === 1 ? 0 : c.i % 2 ? 1 : -1];
    const [far, off] = [(34 + row * 17) * s, side * 13 * s];
    return { x: home.mast.x + Math.cos(aim) * far - Math.sin(aim) * off, y: home.mast.y + Math.sin(aim) * far + Math.cos(aim) * off, angle: aim };
  }
  if (c.post === "mend") {
    const at = (c.i - (c.of - 1) / 2) * Math.min(24, 180 / c.of);
    return { x: home.x + at * s, y: home.y + (124 + Math.sin(t * 2 + c.i) * 2.5) * s, angle: -Math.PI / 2 };
  }
  if (c.post === "shield") {
    const a = -Math.PI / 2 + (c.i - (c.of - 1) / 2) * Math.min(0.42, 4.4 / c.of) + Math.sin(t * 0.5) * 0.04;
    return { x: home.x + Math.cos(a) * BUBBLE.rx * 1.03 * s, y: home.y + (BUBBLE.y + Math.sin(a) * BUBBLE.ry * 1.03) * s, angle: a };
  }
  const a = (c.i / c.of) * Math.PI * 2 + t * 0.22;
  return { x: home.x + Math.cos(a) * 186 * s, y: home.y + (34 + Math.sin(a) * 34) * s, angle: Math.atan2(Math.cos(a) * 34, -Math.sin(a) * 186) };
}

export function moveCraft(craft: Craft[], cities: Berth[], dt: number, t: number): void {
  for (const c of craft) {
    const home = cities[c.team];
    if (!home) continue;
    const to = berth(c, home, cities, t);
    if (!c.placed) {
      // They come up from the world below.
      c.x = dt === Infinity ? to.x : home.x + (noise2(c.i, c.team) - 0.5) * 300 * home.s;
      c.y = dt === Infinity ? to.y : home.y + 340 * home.s;
      c.placed = true;
    }
    c.x = ease(c.x, to.x, dt, 2.6);
    c.y = ease(c.y, to.y, dt, 2.6);
    const turn = Math.atan2(Math.sin(to.angle - c.angle), Math.cos(to.angle - c.angle));
    c.angle += turn * (1 - Math.exp(-dt * 4));
  }
}

export function drawCraft(ctx: Ctx, c: Craft, s: number, colour: string, t: number, pal: Palette): void {
  const size = Math.max(4.4, 7.6 * s) * (c.mine ? 1.35 : 1);
  glow(ctx, c.x - Math.cos(c.angle) * size, c.y - Math.sin(c.angle) * size, size * (2.2 + 0.4 * Math.sin(t * 9 + c.i)), colour, 0.85);
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(c.angle);
  ctx.beginPath();
  ctx.moveTo(size * 1.3, 0);
  ctx.lineTo(-size * 0.7, size * 0.72);
  ctx.lineTo(-size * 0.35, 0);
  ctx.lineTo(-size * 0.7, -size * 0.72);
  ctx.closePath();
  ctx.fillStyle = c.mine ? pal.spark! : mix(colour, pal.paper!, 0.25);
  ctx.fill();
  ctx.strokeStyle = fade(pal.space1!, 0.8);
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.restore();
  if (!c.mine) return;
  ctx.strokeStyle = fade(pal.spark!, 0.75);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(c.x, c.y, size * 1.8, 0, Math.PI * 2);
  ctx.stroke();
}

/** Ferries between the cities: streaks of light on long curves. The yellow ones are Eko's. */
export function drawFerries(ctx: Ctx, cities: Berth[], t: number, unit: number, dim: number, pal: Palette): void {
  const n = Math.min(12, cities.length * 4);
  ctx.save();
  ctx.lineCap = "round";
  for (let i = 0; i < n; i++) {
    const a = cities[i % cities.length]!;
    const b = cities[(i + 1 + (i % Math.max(1, cities.length - 1))) % cities.length]!;
    if (a === b) continue;
    const k = (t * (0.028 + noise2(i, 41) * 0.022) + noise2(i, 42)) % 1;
    const lift = (noise2(i, 43) - 0.35) * 210 * unit;
    const at = (q: number): Point => {
      const e = q * q * (3 - 2 * q);
      return { x: a.x + (b.x - a.x) * e, y: a.y + 40 * a.s + (b.y + 40 * b.s - a.y - 40 * a.s) * e - Math.sin(e * Math.PI) * lift };
    };
    const show = Math.min(1, k * 9, (1 - k) * 9) * (1 - dim * 0.4);
    const colour = i % 3 === 0 ? pal.taxi! : i % 3 === 1 ? pal.glass1! : pal.paper!;
    const head = at(k);
    for (let j = 1; j <= 5; j++) {
      const [p, q] = [at(Math.max(0, k - j * 0.011)), at(Math.max(0, k - (j - 1) * 0.011))];
      ctx.strokeStyle = fade(colour, show * 0.5 * (1 - j / 6));
      ctx.lineWidth = unit * (2.2 - j * 0.3);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(q.x, q.y);
      ctx.stroke();
    }
    ctx.fillStyle = fade(colour, show);
    ctx.fillRect(head.x - 2.4 * unit, head.y - 1.5 * unit, 4.8 * unit, 3 * unit);
  }
  ctx.restore();
}
