import { fade, mix } from "../../stage/paint";
import type { CityPlan, Kit, Stone } from "./kit";

/** Zazzau, the walled city: the great wall with its horned towers goes all the way round, and one tall gate stands open. */

const WALL = 46;

/** The pointed horns along the top of a Hausa wall. */
function horns(k: Kit, x0: number, x1: number, y: (x: number) => number, count: number, size: number, stone: Stone): void {
  for (let i = 0; i <= count; i++) {
    const x = x0 + ((x1 - x0) * i) / count;
    const p = new Path2D();
    p.moveTo(x - size * 0.42, y(x) + 1);
    p.quadraticCurveTo(x - size * 0.3, y(x) - size * 0.7, x, y(x) - size);
    p.quadraticCurveTo(x + size * 0.3, y(x) - size * 0.7, x + size * 0.42, y(x) + 1);
    k.solid(p, k.across(x - size * 0.42, x + size * 0.42, stone));
  }
}

function arch(x: number, foot: number, w: number, tall: number): Path2D {
  const p = new Path2D();
  p.moveTo(x - w / 2, foot);
  p.lineTo(x - w / 2, foot - tall * 0.5);
  p.quadraticCurveTo(x - w / 2, foot - tall * 0.86, x, foot - tall);
  p.quadraticCurveTo(x + w / 2, foot - tall * 0.86, x + w / 2, foot - tall * 0.5);
  p.lineTo(x + w / 2, foot);
  p.closePath();
  return p;
}

function hull(k: Kit): void {
  const { pal } = k;
  const mud = k.stone("mud");
  const deep: Stone = [mix(mud[0], pal.space1!, 0.45), mix(mud[0], mud[1], 0.6), mix(mud[1], mud[2], 0.55)];
  // Three drums, one under the other, each standing on arches of its own.
  for (const [rx, y, tall, dip] of [[62, 74, 34, 9], [104, 42, 34, 14], [152, 2, 42, 20]] as const) {
    const p = new Path2D();
    p.moveTo(-rx, y);
    p.lineTo(-rx * 0.93, y + tall);
    p.ellipse(0, y + tall, rx * 0.93, dip, 0, Math.PI, 0, true);
    p.lineTo(rx, y);
    p.closePath();
    k.solid(p, k.across(-rx, rx, deep));
    const n = Math.round(rx / 7);
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n - 0.5) * Math.PI * 0.9;
      const w = 11 * Math.cos(a);
      const foot = y + tall * 0.86 + Math.cos(a) * dip;
      k.solid(arch(Math.sin(a) * rx * 0.95, foot, w, tall * 0.6), fade(pal.space1!, 0.62));
      k.win(Math.sin(a) * rx * 0.95 - w * 0.28, foot - tall * 0.34, w * 0.56, tall * 0.3, i % 3 === 1 ? 1 : 0, true);
    }
  }
}

/** Raised plaster: a knot of circles and points, as on the emir's palace. */
function knot(k: Kit, x: number, y: number, r: number): void {
  const { ctx, pal } = k;
  ctx.strokeStyle = fade(pal.mud1!, 0.85);
  ctx.lineWidth = 1.3;
  for (const [dx, dy] of [[-0.42, 0], [0.42, 0], [0, -0.42], [0, 0.42]] as const) {
    ctx.beginPath();
    ctx.arc(x + dx * r, y + dy * r, r * 0.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(x - r, y);
  ctx.lineTo(x, y - r);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x, y + r);
  ctx.closePath();
  ctx.stroke();
}

function inside(k: Kit): void {
  const { pal } = k;
  const mud = k.stone("mud");
  const dim: Stone = [mud[0], mix(mud[0], mud[1], 0.7), mix(mud[1], mud[2], 0.4)];
  // Three huge arches, one behind another, with the sky showing through.
  for (const [x, w, tall, thick] of [[-74, 74, 118, 11], [70, 70, 104, 10]] as const) {
    const p = arch(x, -4, w, tall);
    p.addPath(arch(x, -4, w - thick * 2, tall - thick * 1.5));
    k.ctx.fillStyle = k.across(x - w / 2, x + w / 2, dim);
    k.ctx.fill(p, "evenodd");
    for (let i = 0; i < 13; i++) {
      const t = i / 12;
      const a = Math.PI * (1 - t);
      const [px, py] = [x + Math.cos(a) * (w - thick) * 0.5, -4 - tall * 0.47 - Math.sin(a) * tall * 0.42];
      k.win(px - 1.3, py - 1.3, 2.6, 2.6, 1);
    }
  }
  // The great tower, narrowing, with its beams sticking out.
  k.tower(-2, -4, 52, 164, mud, 26);
  for (let r = 0; r < 6; r++) {
    const y = -30 - r * 23;
    const half = 24 - r * 2.3;
    for (let i = -2; i <= 2; i++) k.line([[-2 + i * half * 0.42, y], [-2 + i * half * 0.42 + 3.4, y + 1.4]], 1.7, pal.mud3!);
    k.grid(-2 - half * 0.72, y - 16, half * 1.44, 12, 4, 1, { arch: true, gaps: 0, fill: 0.5, tone: r % 2 ? 1 : 0 });
  }
  horns(k, -14, 10, () => -167, 3, 15, mud);
  k.wash(-2, -60, 30, 60);
  k.wash(-2, -158, 20, 30, 1);
  // Houses with rounded roofs, and flat ones.
  for (const [x, w, tall] of [[-118, 30, 60], [-44, 26, 66], [34, 26, 72], [112, 30, 62], [-90, 26, 58], [86, 28, 62]] as const) {
    k.tower(x, -2, w, tall, dim);
    k.dome(x, -tall, w * 0.46, w * 0.36, mud, 0.8);
    k.grid(x - w / 2 + 3, -tall + 3, w - 6, 18, 4, 2, { arch: true });
  }
}

function wall(k: Kit): void {
  const { pal } = k;
  const mud = k.stone("mud");
  const rx = 158;
  const front = (x: number) => 2 + Math.sqrt(Math.max(0, 1 - (x / rx) ** 2)) * 19;
  const top = (x: number) => front(x) - WALL;
  const p = new Path2D();
  p.moveTo(-rx, 2 - WALL);
  for (let i = 0; i <= 40; i++) p.lineTo(-rx + (i / 40) * rx * 2, top(-rx + (i / 40) * rx * 2));
  for (let i = 40; i >= 0; i--) p.lineTo(-rx + (i / 40) * rx * 2, front(-rx + (i / 40) * rx * 2));
  p.closePath();
  k.solid(p, k.across(-rx, rx, mud));
  horns(k, -150, 150, top, 26, 11, mud);
  k.line(Array.from({ length: 41 }, (_, i) => [-rx + (i / 40) * rx * 2, top(-rx + (i / 40) * rx * 2) + 5]), 1.2, fade(pal.mud3!, 0.6));
  for (const x of [-124, -92, -61, 61, 92, 124]) {
    const w = 15 * Math.cos((x / rx) * 1.1);
    k.tower(x, front(x) + 1, w + 3, WALL + 9, mud, w);
    horns(k, x - w * 0.36, x + w * 0.36, () => front(x) - WALL - 8, 2, 9, mud);
    k.win(x - 1.6, front(x) - 38, 3.2, 8, 0, true);
    k.win(x - 1.6, front(x) - 22, 3.2, 8, 1, true);
  }
  for (const x of [-108, -76, 76, 108]) {
    knot(k, x, front(x) - 21, 8.5);
    k.wash(x, front(x) - 4, 17, 34);
  }
  for (const x of [-124, -92, -61, 61, 92, 124]) k.wash(x, front(x) - 2, 11, 44, x % 2 ? 1 : 0);
}

/** The gate stands open, and the light of the city comes out through it. */
function gate(k: Kit): void {
  const { ctx, pal } = k;
  const mud = k.stone("mud");
  k.tower(0, 24, 92, 74, mud, 80);
  horns(k, -37, 37, () => -49, 6, 17, mud);
  const mouth = arch(0, 23, 42, 56);
  k.solid(mouth, mix(pal.space1!, pal.mud3!, 0.35));
  ctx.strokeStyle = pal.mud1!;
  ctx.lineWidth = 2.6;
  ctx.stroke(arch(0, 23, 48, 62));
  for (let i = 0; i < 5; i++) {
    const w = 30 - i * 5;
    k.wins.push({ x: -w / 2, y: -20 + i * 7.6, w, h: 42 - i * 7.6, arch: true, tone: i === 4 ? 2 : i % 2 ? 0 : 1, k: 0.04 + i * 0.05 });
  }
  k.wash(0, 20, 46, 60, 1, 0.05);
  for (const x of [-35, 35]) {
    k.wash(x, 22, 13, 60, 0);
    knot(k, x, -22, 7.5);
    knot(k, x, 2, 7.5);
  }
}

export const zazzau: CityPlan = {
  mast: [-2, -190],
  paint(k) {
    hull(k);
    k.disc(0, 1, 158, 20, k.stone("mud")[0]);
    inside(k);
    k.garden(-134, -30, 24, 27);
    k.garden(136, -30, 22, 25);
    wall(k);
    gate(k);
  },
};
