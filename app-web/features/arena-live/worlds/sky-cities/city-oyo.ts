import { fade, mix } from "../../stage/paint";
import type { CityPlan, Kit, Stone } from "./kit";

/** Oyo, the palace city: courtyard after courtyard under steep roofs, carved posts along every verandah, all of it carried on a talking drum. */

function hull(k: Kit): void {
  const { ctx, pal } = k;
  const wood: Stone = [mix(pal.wood2!, pal.space1!, 0.4), pal.wood2!, pal.wood1!];
  // An hourglass: wide at the deck, narrow in the middle, wide again.
  const p = new Path2D();
  p.moveTo(-150, 8);
  p.bezierCurveTo(-120, 34, -46, 44, -38, 66);
  p.bezierCurveTo(-34, 84, -72, 92, -84, 108);
  p.ellipse(0, 108, 84, 12, 0, Math.PI, 0, true);
  p.bezierCurveTo(72, 92, 34, 84, 38, 66);
  p.bezierCurveTo(46, 44, 120, 34, 150, 8);
  p.closePath();
  k.solid(p, k.across(-150, 150, wood));
  ctx.save();
  ctx.clip(p);
  // The cords, drawn tight from head to head.
  for (let i = 0; i <= 26; i++) {
    const a = (i / 26 - 0.5) * Math.PI * 0.98;
    const [s, c] = [Math.sin(a), Math.cos(a)];
    ctx.strokeStyle = fade(s > 0.2 ? pal.thatch1! : pal.thatch2!, 0.35 + 0.5 * c);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(s * 150, 10 + c * 16);
    ctx.bezierCurveTo(s * 104, 40 + c * 10, s * 37, 48 + c * 5, s * 38, 66 + c * 3);
    ctx.bezierCurveTo(s * 37, 84 + c * 4, s * 72, 90 + c * 8, s * 84, 108 + c * 10);
    ctx.stroke();
  }
  ctx.restore();
  for (const [y, rx, dip, w] of [[66, 39, 6, 8], [109, 85, 12, 6]] as const) {
    ctx.strokeStyle = k.across(-rx, rx, wood);
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.ellipse(0, y, rx, dip, 0, 0, Math.PI);
    ctx.stroke();
  }
  k.ring(0, 64.5, 37, 6, 13, 3.8, 3.4, 1);
  k.ring(0, 107.5, 82, 12, 26, 3.6, 3.2, 0);
}

/** A steep roof of thatch, ridged, with its gable to us. */
function roof(k: Kit, x: number, y: number, half: number, tall: number, bright = 1): void {
  const { ctx, pal } = k;
  const straw = k.stone("thatch");
  const p = new Path2D();
  p.moveTo(x - half, y);
  p.quadraticCurveTo(x - half * 0.34, y - tall * 0.38, x, y - tall);
  p.quadraticCurveTo(x + half * 0.34, y - tall * 0.38, x + half, y);
  p.quadraticCurveTo(x, y + half * 0.1, x - half, y);
  k.solid(p, k.across(x - half, x + half, straw, bright));
  ctx.save();
  ctx.clip(p);
  const lines = Math.round(half / 3.2);
  for (let i = -lines; i <= lines; i++) {
    const s = i / lines;
    ctx.strokeStyle = s > 0.1 ? fade(pal.thatch1!, 0.4 * bright) : fade(pal.thatch3!, 0.5);
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x + s * half, y + 2);
    ctx.quadraticCurveTo(x + s * half * 0.34, y - tall * 0.38, x, y - tall);
    ctx.stroke();
  }
  ctx.restore();
  k.line([[x, y - tall + 2], [x, y - tall - 7]], 1.8, pal.wood1!);
  k.disc(x, y - tall - 8, 2.2, 2.6, mix(pal.thatch1!, pal.paper!, 0.3));
}

/** One carved verandah post: a base, a figure, a bowl on its head. */
function post(k: Kit, x: number, foot: number, tall: number): void {
  const { pal } = k;
  const wood: Stone = [pal.wood2!, pal.wood1!, mix(pal.wood1!, pal.paper!, 0.45)];
  const g = (w: number) => k.across(x - w, x + w, wood);
  const u = tall / 40;
  k.poly([[x - 4 * u, foot], [x - 3 * u, foot - 6 * u], [x + 3 * u, foot - 6 * u], [x + 4 * u, foot]], g(4 * u));
  k.poly([[x - 3 * u, foot - 6 * u], [x - 1.8 * u, foot - 14 * u], [x - 3.4 * u, foot - 22 * u], [x + 3.4 * u, foot - 22 * u], [x + 1.8 * u, foot - 14 * u], [x + 3 * u, foot - 6 * u]], g(3.4 * u));
  k.disc(x, foot - 25.5 * u, 2.7 * u, 3.5 * u, g(2.7 * u));
  k.poly([[x - 1.6 * u, foot - 28 * u], [x - 4.4 * u, foot - 34 * u], [x + 4.4 * u, foot - 34 * u], [x + 1.6 * u, foot - 28 * u]], g(4.4 * u));
  k.poly([[x - 4.8 * u, foot - 34 * u], [x - 4.8 * u, foot - 40 * u], [x + 4.8 * u, foot - 40 * u], [x + 4.8 * u, foot - 34 * u]], g(4.8 * u));
}

/** A hall: lit rooms behind a row of posts, under one roof. */
function hall(k: Kit, x: number, foot: number, half: number, tall: number, rise: number, posts: number, tone: 0 | 1 = 0): void {
  const { pal } = k;
  const wall: Stone = [pal.wood2!, mix(pal.wood2!, pal.mud2!, 0.55), mix(pal.mud2!, pal.mud1!, 0.3)];
  k.tower(x, foot, half * 1.72, tall, wall, half * 1.72, 0.8);
  k.grid(x - half * 0.8, foot - tall + 2, half * 1.6, tall - 4, Math.round(half / 3.6), tall > 26 ? 2 : 1, { arch: true, gaps: 0.05, fill: 0.62, tone });
  for (let i = 0; i < posts; i++) post(k, x + ((i + 0.5) / posts - 0.5) * half * 1.86, foot + 1, tall);
  k.wash(x, foot - tall * 0.4, half, tall * 0.9, tone);
  roof(k, x, foot - tall + 2, half * 1.16, rise);
  k.wash(x, foot - tall - 2, half * 0.9, rise * 0.5);
}

function tree(k: Kit, x: number, foot: number, size: number): void {
  const { pal, ctx } = k;
  k.line([[x, foot], [x, foot - size]], size * 0.12, pal.wood2!);
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4;
    ctx.fillStyle = mix(pal.leaf2!, pal.leaf1!, Math.max(0, 0.18 + Math.cos(a) * 0.4));
    ctx.beginPath();
    ctx.ellipse(x + Math.cos(a) * size * 0.32, foot - size * 1.05 + Math.sin(a) * size * 0.2, size * 0.32, size * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

export const oyo: CityPlan = {
  mast: [0, -200],
  paint(k) {
    const { pal } = k;
    hull(k);
    const wood: Stone = [mix(pal.wood2!, pal.space1!, 0.3), pal.wood2!, pal.wood1!];
    k.disc(0, 8, 154, 22, k.across(-154, 154, wood));
    k.disc(0, 3, 150, 20, k.across(-150, 150, [mix(pal.leaf2!, pal.space1!, 0.6), pal.leaf2!, mix(pal.leaf2!, pal.leaf1!, 0.5)]));
    k.ring(0, 9, 150, 20, 48, 4.2, 3.4, 1);
    for (const [x, s] of [[-128, 26], [-34, 30], [34, 32], [130, 24]] as const) tree(k, x, -6, s);
    hall(k, -92, -10, 33, 26, 56, 5);
    hall(k, 92, -10, 33, 26, 56, 5);
    // The king's house: roof over roof over roof.
    k.tower(0, -8, 104, 38, wood, 104);
    hall(k, 0, -6, 52, 38, 40, 7, 1);
    k.tower(0, -72, 46, 22, [pal.wood2!, mix(pal.wood2!, pal.mud2!, 0.6), pal.mud1!]);
    k.grid(-20, -92, 40, 17, 7, 1, { arch: true, gaps: 0, fill: 0.6 });
    for (let i = 0; i < 6; i++) post(k, -22.5 + i * 9, -71, 22);
    roof(k, 0, -91, 40, 58);
    hall(k, -52, 8, 25, 20, 34, 5, 1);
    hall(k, 56, 8, 25, 20, 34, 5, 1);
    hall(k, -112, 8, 19, 16, 28, 4);
    k.garden(118, 10, 25, 24);
    tree(k, -80, 15, 18);
    tree(k, 0, 19, 17);
    tree(k, 86, 17, 16);
  },
};
