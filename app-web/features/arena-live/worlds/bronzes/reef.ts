import { DEPTHS } from "@/lib/domain/arena-live/worlds/bronzes";
import { seededRng, type Rng } from "@/lib/domain/utme/random";
import { fade } from "../../stage/paint";
import type { Ctx, Palette } from "../../stage/types";
import { shelfY, type Layout } from "./layout";

/**
 * The sea stacks the bronzes lie on, and what grows there. Everything is painted twice from the same numbers: as it
 * looks with no light, and as a lamp shows it. `tone` turns a colour into what is seen at that height.
 */
export type Tone = (colour: string, y: number) => string;

/** One tall stack per crew, with a shelf at each depth. The first shelf is its top. */
function stack(l: Layout, team: number, bottom: number): Path2D {
  const rng = seededRng(`stack:${team}`);
  const { u, step } = l;
  const cx = l.lanes[team]!;
  const p = new Path2D();
  const wobble = (n: number) => (rng() - 0.5) * n;
  /** How far each shelf reaches out, and how deep the hollow under it is. */
  const reach = Array.from({ length: DEPTHS + 1 }, () => wobble(0.05));
  const waist = Array.from({ length: DEPTHS + 1 }, () => wobble(0.09));
  const top = shelfY(l, 1);
  p.moveTo(cx + u * 0.06, top + step * 0.04);
  p.quadraticCurveTo(cx + u * 0.05, top, cx + u * 0.1, top);
  p.lineTo(cx + u * 0.33, top - step * 0.01);
  p.quadraticCurveTo(cx + u * 0.4, top + step * 0.02, cx + u * 0.38, top + step * 0.18);
  for (let d = 1; d <= DEPTHS; d++) {
    const y = shelfY(l, d) + step * 0.2;
    const out = cx + u * (0.4 + d * 0.022 + waist[d]! * 1.3);
    p.quadraticCurveTo(out + wobble(u * 0.06), y + step * 0.2, out - u * 0.03 + wobble(u * 0.04), y + step * 0.42);
    p.quadraticCurveTo(out + u * 0.05, y + step * 0.6, out + u * 0.02, y + step * 0.8);
  }
  p.lineTo(cx + u * 0.62, bottom);
  p.lineTo(cx - u * 0.12, bottom);
  for (let d = DEPTHS; d >= 1; d--) {
    const y = shelfY(l, d);
    const wall = cx + u * (0.215 - d * 0.014 + waist[d]!);
    if (d === DEPTHS) p.quadraticCurveTo(cx - u * 0.02, y + step * 0.3, cx + u * 0.02, y + step * 0.16);
    else {
      p.lineTo(wall, shelfY(l, d + 1));
      p.bezierCurveTo(wall + u * 0.02, y + step * 0.62, wall - u * 0.01, y + step * 0.34, cx + u * 0.1, y + step * (0.2 + waist[d]!));
    }
    // The lip of the shelf.
    p.quadraticCurveTo(cx + u * (0.03 + reach[d]!), y + step * 0.12, cx + u * (0.05 + reach[d]!), y);
    if (d > 1) p.lineTo(cx + u * 0.2, y);
  }
  p.closePath();
  return p;
}

export function fan(ctx: Ctx, x: number, y: number, size: number, a: number, rng: Rng, depth = 0): void {
  const len = size * (0.36 - depth * 0.045) * (0.8 + rng() * 0.4);
  const [nx, ny] = [x + Math.cos(a) * len, y + Math.sin(a) * len];
  ctx.lineWidth = Math.max(0.8, size * (0.075 - depth * 0.014));
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo((x + nx) / 2 + (rng() - 0.5) * len * 0.3, (y + ny) / 2, nx, ny);
  ctx.stroke();
  if (depth < 4) for (const side of [-1, 1]) if (depth < 2 || rng() > 0.18) fan(ctx, nx, ny, size, a + side * (0.26 + rng() * 0.24), rng, depth + 1);
}

function brain(ctx: Ctx, x: number, y: number, r: number, colour: string, line: string): void {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.78, 0, Math.PI, 0);
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = line;
  ctx.lineWidth = Math.max(0.8, r * 0.1);
  for (let k = -3; k <= 3; k++) {
    ctx.beginPath();
    for (let i = 0; i <= 8; i++) ctx.lineTo(x + k * r * 0.3 + Math.sin(i * 1.7 + k) * r * 0.1, y - r + (i * r) / 8);
    ctx.stroke();
  }
  ctx.restore();
}

function tubes(ctx: Ctx, x: number, y: number, size: number, colour: string, mouth: string, rng: Rng): void {
  for (let i = 0; i < 4; i++) {
    const [tx, tall] = [x + (i - 1.5) * size * 0.26, size * (0.55 + rng() * 0.6)];
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(tx - size * 0.07, y);
    ctx.quadraticCurveTo(tx - size * 0.13, y - tall * 0.6, tx - size * 0.11, y - tall);
    ctx.lineTo(tx + size * 0.11, y - tall);
    ctx.quadraticCurveTo(tx + size * 0.13, y - tall * 0.6, tx + size * 0.07, y);
    ctx.fill();
    ctx.fillStyle = mouth;
    ctx.beginPath();
    ctx.ellipse(tx, y - tall, size * 0.11, size * 0.05, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** What has settled along one shelf, away from the bronze itself. */
function garden(ctx: Ctx, l: Layout, team: number, d: number, tone: Tone, pal: Palette): void {
  const rng = seededRng(`garden:${team}:${d}`);
  const [cx, y, s] = [l.lanes[team]!, shelfY(l, d), l.s];
  const at = (k: number) => cx + l.u * k;
  const hue = (i: number) => [pal.coral!, pal.coral2!, pal.jelly!, pal.patina!][i % 4]!;
  const pick = Math.floor(rng() * 4);
  ctx.strokeStyle = tone(hue(pick), y);
  ctx.lineCap = "round";
  fan(ctx, at(0.345), y + 2, (44 + rng() * 22) * s, -Math.PI / 2 + 0.2, rng);
  brain(ctx, at(0.07), y + 3, (8 + rng() * 5) * s, tone(hue(pick + 1), y), tone(pal.rock2!, y));
  if (rng() > 0.4) tubes(ctx, at(0.1) - 2, y + l.step * 0.17, 17 * s, tone(hue(pick + 2), y), tone(pal.rock2!, y), rng);
  // Hanging off the lip and down the outer wall.
  ctx.strokeStyle = tone(pal.weed!, y);
  for (let i = 0; i < 7; i++) {
    const [x, len] = [at(0.06 + rng() * 0.12), (12 + rng() * 22) * s];
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    ctx.moveTo(x, y + l.step * 0.1);
    ctx.quadraticCurveTo(x - 4 * s, y + l.step * 0.1 + len * 0.6, x + (rng() - 0.6) * 10 * s, y + l.step * 0.1 + len);
    ctx.stroke();
  }
  ctx.strokeStyle = tone(hue(pick + 2), y);
  if (d > 1) fan(ctx, at(0.13 + rng() * 0.02), y + l.step * 0.24, (16 + rng() * 12) * s, Math.PI / 2 + 0.5, rng);
  ctx.strokeStyle = tone(hue(pick + 3), y);
  fan(ctx, at(0.3), y + 2, (18 + rng() * 16) * s, -Math.PI / 2 - 0.15, rng);
  for (let i = 0; i < 4; i++) brain(ctx, at(0.3 + rng() * 0.1), y + l.step * (0.35 + i * 0.2), (4 + rng() * 6) * s, tone(hue(pick + i), y), tone(pal.rock2!, y));
}

/** All the stacks, with their strata, their growth and a lit edge along each shelf. */
export function paintReef(ctx: Ctx, l: Layout, bottom: number, tone: Tone, pal: Palette, rim: (y: number) => string): void {
  l.lanes.forEach((cx, team) => {
    const path = stack(l, team, bottom);
    const [top, u] = [shelfY(l, 1), l.u];
    const g = ctx.createLinearGradient(0, top, 0, bottom);
    for (let i = 0; i <= 6; i++) {
      const y = top + ((bottom - top) * i) / 6;
      g.addColorStop(i / 6, tone(i % 2 ? pal.rock! : pal.sand!, y));
    }
    ctx.fillStyle = g;
    ctx.fill(path);
    ctx.save();
    ctx.clip(path);
    const rng = seededRng(`strata:${team}`);
    for (let y = top + 6; y < bottom; y += l.step * 0.085) {
      ctx.strokeStyle = tone(rng() > 0.45 ? pal.rock2! : pal.rock!, y);
      ctx.globalAlpha = 0.35 + rng() * 0.4;
      ctx.lineWidth = (0.8 + rng() * 3.4) * l.s;
      ctx.beginPath();
      for (let k = 0; k <= 8; k++) ctx.lineTo(cx - u * 0.14 + u * 0.1 * k, y + Math.sin(k * 1.4 + y * 0.05 + team) * 3 * l.s + rng() * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // The far side falls into shadow, which makes a wall of it.
    const side = ctx.createLinearGradient(cx + u * 0.16, 0, cx + u * 0.52, 0);
    side.addColorStop(0, fade(pal.sea4!, 0));
    side.addColorStop(1, fade(pal.sea4!, 0.72));
    ctx.fillStyle = side;
    ctx.fillRect(cx - u * 0.2, top - 4, u, bottom - top + 8);
    ctx.restore();
    for (let d = 1; d <= DEPTHS; d++) {
      garden(ctx, l, team, d, tone, pal);
      const y = shelfY(l, d);
      ctx.strokeStyle = rim(y);
      ctx.lineWidth = Math.max(1.2, 2.2 * l.s);
      ctx.beginPath();
      ctx.moveTo(cx + u * 0.075, y + 1.5);
      ctx.lineTo(cx + u * (d === 1 ? 0.35 : 0.21), y + 0.5);
      ctx.stroke();
    }
  });
}
