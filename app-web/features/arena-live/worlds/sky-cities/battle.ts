import { POWER, type Report } from "@/lib/domain/arena-live/worlds/sky-cities";
import { clamp, glow, teamColour } from "../../stage/paint";
import type { Ctx, Palette } from "../../stage/types";
import type { Berth } from "./craft";
import { BUBBLE, drawBeam, drawMast, drawShield, drawStream, edgeOf, type Point } from "./light";
import { actAt, endOf, through, type Act } from "./timeline";

export interface BattleLook {
  report: Report;
  acts: Act[];
  /** Milliseconds into the film. */
  ms: number;
  homes: Array<Berth & { flash: number }>;
  shields: HTMLCanvasElement[];
  unit: number;
  t: number;
  /** No movement: everything the round did, in one picture. */
  still: boolean;
}

/** What a beam is aimed at: the middle of the town, above its deck. */
export function heartOf(h: Berth): Point {
  return { x: h.x, y: h.y - 48 * h.s };
}

/** A city, its shield and the beams aimed at it, in the order that puts every beam behind the cities it only passes. */
export function drawBattle(ctx: Ctx, look: BattleLook, town: (team: number) => void, pal: Palette): void {
  const { report, acts, ms, homes, still, unit, t } = look;
  const act = actAt(acts, ms);
  const end = endOf(acts);
  const last = acts.at(-1)!;
  const full = POWER.beam * (report.double ? 2 : 1);
  const firing = report.beams.filter((b) => still || (act?.kind === "beams" && act.team === b.from));
  const k = still ? 0.6 : act?.kind === "beams" ? through(act, ms) : -1;
  const reach = (b: { from: number; to: number }) => Math.hypot(homes[b.from]!.x - homes[b.to]!.x, homes[b.from]!.y - homes[b.to]!.y);
  const aimed = new Map<number, number>();
  for (const b of firing) aimed.set(b.to, Math.max(aimed.get(b.to) ?? 0, reach(b)));
  // Targets first, the longest shot first of all; whoever is only in the way comes after, and stands in front.
  const order = homes.map((_, i) => i).sort((a, b) => (aimed.get(b) ?? 0) - (aimed.get(a) ?? 0) || homes[a]!.y - homes[b]!.y);

  for (const team of order) {
    const h = homes[team]!;
    town(team);
    const power = report.shields[team]! / full;
    if (power > 0) {
      const up = still ? 1 : Math.min(clamp((ms - 60) / 700), clamp((end - ms) / 600));
      drawShield(ctx, look.shields[team]!, h, h.s, up, power, h.flash);
    }
    for (const b of firing) {
      if (b.to !== team) continue;
      const from = homes[b.from]!;
      const edge = power > 0 ? edgeOf(from.mast, h, h.s) : null;
      drawBeam(ctx, { from: from.mast, to: heartOf(h), edge, colour: teamColour(pal, b.from), power: b.power / full, past: b.took / Math.max(1, b.power), k, t }, unit, pal);
    }
  }
  for (const from of new Set(firing.map((b) => b.from))) {
    const power = firing.reduce((sum, b) => sum + (b.from === from ? b.power : 0), 0) / full;
    drawMast(ctx, homes[from]!.mast, teamColour(pal, from), power, k, unit, pal);
  }
  if (!still) for (const b of firing) if (b.gave > 0) drawStream(ctx, heartOf(homes[b.to]!), homes[b.from]!.mast, clamp((k - 0.44) / 0.56), b.gave / full, unit, pal);
  if (act?.kind !== "mend" && !still) return;
  homes.forEach((h, team) => {
    const now = still ? 0.4 : through(last, ms);
    if (report.kept[team]! > 0 && !still) drawStream(ctx, { x: h.x, y: h.y + (BUBBLE.y - BUBBLE.ry) * h.s }, heartOf(h), now, report.kept[team]! / full, h.s, pal);
    mend(ctx, h, (report.mends[team]! + report.relit[team]!) / full, now, pal);
  });
}

/** The workshops: sparks of new light climbing up through the city. */
function mend(ctx: Ctx, h: Berth, amount: number, k: number, pal: Palette): void {
  if (amount <= 0 || k >= 1) return;
  for (let i = 0; i < 5; i++) {
    const from = { x: h.x + (i - 2) * 44 * h.s, y: h.y + 104 * h.s };
    drawStream(ctx, from, { x: h.x + (i - 2) * 38 * h.s, y: h.y - (70 + (2 - Math.abs(i - 2)) * 40) * h.s }, clamp(k * 1.2 - i * 0.04), amount * 0.5, h.s, pal);
  }
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.translate(h.x, h.y + (90 - k * 210) * h.s);
  ctx.scale(1, 0.16);
  glow(ctx, 0, 0, 170 * h.s, pal.window!, Math.sin(k * Math.PI) * 0.75);
  ctx.restore();
}
