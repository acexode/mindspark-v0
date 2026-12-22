import { mix } from "../../stage/paint";
import type { CityPlan, Kit, Stone } from "./kit";

/** Nok, the clay city: terraces and domes the colour of fired earth, watched over by a head like the ones Nok made. */

function hull(k: Kit): void {
  const { ctx, pal } = k;
  const clay = k.stone("clay");
  // A great pot, cut with the potter's lines.
  const p = new Path2D();
  p.moveTo(-158, -2);
  p.bezierCurveTo(-168, 42, -118, 96, -34, 108);
  p.quadraticCurveTo(0, 118, 34, 108);
  p.bezierCurveTo(118, 96, 168, 42, 158, -2);
  p.closePath();
  k.solid(p, k.across(-158, 158, [mix(clay[0], pal.space1!, 0.35), clay[1], clay[2]]));
  ctx.save();
  ctx.clip(p);
  const band = (y: number, dip: number, rx: number, width: number, colour: string) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.ellipse(0, y, rx, dip, 0, 0, Math.PI);
    ctx.stroke();
  };
  band(-2, 34, 160, 2.2, `${pal.clay3!}aa`);
  band(24, 34, 152, 2.2, `${pal.clay3!}aa`);
  // Zigzags between the lines.
  ctx.strokeStyle = `${pal.clay1!}b8`;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  for (let i = 0; i <= 44; i++) {
    const a = (i / 44 - 0.5) * Math.PI;
    const [x, y] = [Math.sin(a) * 156, 0 + Math.cos(a) * 34 + (i % 2 ? 7 : 20)];
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  }
  ctx.stroke();
  ctx.restore();
  k.ring(0, 38, 134, 30, 30, 5, 5, 0, true);
  k.ring(0, 56, 104, 26, 20, 4.4, 3.6, 1);
  k.ring(0, 76, 62, 18, 12, 4, 3.4, 0);
}

function terrace(k: Kit, x: number, y: number, rx: number, tall: number, count: number, clay: Stone, tone: 0 | 1 = 0): void {
  const dip = rx * 0.13;
  const p = new Path2D();
  p.moveTo(x - rx, y - tall);
  p.lineTo(x - rx, y);
  p.ellipse(x, y, rx, dip, 0, Math.PI, 0, true);
  p.lineTo(x + rx, y - tall);
  p.closePath();
  k.solid(p, k.across(x - rx, x + rx, clay));
  k.disc(x, y - tall, rx, dip, k.across(x - rx, x + rx, [clay[1], mix(clay[1], clay[2], 0.6), clay[2]]));
  for (const at of [-0.6, 0, 0.6]) k.wash(x + at * rx, y - tall + dip * 0.8 + 8, rx * 0.34, tall * 0.8, tone);
  k.ring(x, y - tall + 3, rx * 0.97, dip, count, Math.min(6, (rx * 2.6) / count), tall * 0.58, tone, true);
}

/** Long and still: arched brows, eyes cut as triangles, hair in ridges. The eyes are windows. */
function head(k: Kit, x: number, foot: number): void {
  const { ctx, pal } = k;
  const clay = k.stone("clay");
  const at = (dx: number, dy: number): [number, number] => [x + dx, foot + dy];
  k.poly([at(-19, 0), at(-16, -30), at(17, -30), at(20, 0)], k.across(x - 20, x + 20, clay, 0.7));
  for (let i = 0; i < 3; i++) k.line([at(-17.4 + i * 0.6, -5 - i * 7), at(0, -2 - i * 7), at(18.4 - i * 0.6, -5 - i * 7)], 2.6, i % 2 ? pal.clay1! : pal.clay2!);
  // Three knots of hair, then the cap.
  for (const [dx, dy, r] of [[-22, -118, 9.5], [0, -128, 11], [22, -118, 9.5]] as const) k.disc(x + dx, foot + dy, r, r * 1.08, k.across(x + dx - r, x + dx + r, clay, 0.85));
  const face = new Path2D();
  face.moveTo(x - 31, foot - 88);
  face.bezierCurveTo(x - 33, foot - 60, x - 26, foot - 34, x - 9, foot - 21);
  face.quadraticCurveTo(x + 1, foot - 15, x + 12, foot - 21);
  face.bezierCurveTo(x + 28, foot - 34, x + 35, foot - 60, x + 33, foot - 88);
  face.closePath();
  k.solid(face, k.across(x - 32, x + 34, clay));
  const cap = new Path2D();
  cap.moveTo(x - 33, foot - 84);
  cap.bezierCurveTo(x - 34, foot - 122, x + 36, foot - 122, x + 35, foot - 84);
  cap.quadraticCurveTo(x + 1, foot - 97, x - 33, foot - 84);
  k.solid(cap, k.across(x - 33, x + 35, [clay[0], mix(clay[0], clay[1], 0.6), clay[1]]));
  ctx.save();
  ctx.clip(cap);
  for (let i = -6; i <= 6; i++) k.line([at(i * 5.6, -80), at(i * 3.6, -116)], 1.2, i > 1 ? `${pal.clay1!}aa` : `${pal.clay3!}aa`);
  ctx.restore();
  for (const side of [-1, 1]) {
    // Ear, brow, and the eye with its pierced middle.
    k.disc(x + side * 33, foot - 62, 4.2, 9, side > 0 ? pal.clay1! : pal.clay3!);
    ctx.strokeStyle = pal.clay3!;
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x + side * 4 + 1, foot - 69);
    ctx.quadraticCurveTo(x + side * 14 + 1, foot - 83, x + side * 27 + 1, foot - 69);
    ctx.stroke();
    ctx.fillStyle = pal.clay3!;
    ctx.beginPath();
    ctx.moveTo(x + side * 5 + 1, foot - 65);
    ctx.quadraticCurveTo(x + side * 14 + 1, foot - 71, x + side * 24 + 1, foot - 65);
    ctx.lineTo(x + side * 14 + 1, foot - 51);
    ctx.closePath();
    ctx.fill();
    k.wins.push({ x: x + side * 14 - 3.2, y: foot - 64.4, w: 8.4, h: 6.4, arch: true, tone: 1, k: 0.03 });
  }
  k.poly([at(-1, -66), at(-6, -45), at(8, -45), at(3, -66)], k.across(x - 6, x + 9, [clay[1], clay[1], clay[2]]));
  k.disc(x - 3, foot - 45.4, 2, 1.3, pal.clay3!);
  k.disc(x + 5, foot - 45.4, 2, 1.3, pal.clay3!);
  k.disc(x + 1, foot - 35.5, 11, 4.8, k.across(x - 10, x + 12, [clay[0], clay[1], clay[2]]));
  k.line([at(-8, -35.5), at(1, -34.4), at(10, -35.5)], 1.3, pal.clay3!);
}

function domed(k: Kit, x: number, foot: number, rx: number, ry: number, bright = 1): void {
  k.dome(x, foot, rx, ry, k.stone("clay"), bright);
  k.line([[x, foot - ry], [x, foot - ry - 7]], 1.6, k.pal.clay2!);
  k.disc(x, foot - ry - 8, 2, 2, k.pal.clay1!);
  k.ring(x, foot - ry * 0.34, rx * 0.86, ry * 0.08, Math.round(rx / 3), 3, ry * 0.2, 0, true);
}

export const nok: CityPlan = {
  mast: [0, -204],
  paint(k) {
    const clay = k.stone("clay");
    const dim: Stone = [clay[0], mix(clay[0], clay[1], 0.65), clay[1]];
    hull(k);
    k.disc(0, -3, 158, 21, k.across(-158, 158, [clay[0], clay[1], clay[2]]));
    for (const [x, rx, ry] of [[-108, 25, 32], [106, 26, 36], [-66, 24, 52], [70, 24, 56]] as const) {
      k.tower(x, -8, rx * 1.7, 18, dim);
      domed(k, x, -24, rx, ry, 0.5);
    }
    terrace(k, 0, 0, 104, 22, 30, clay);
    terrace(k, 0, -24, 78, 20, 24, clay, 1);
    terrace(k, 0, -46, 54, 18, 18, clay);
    k.wash(0, -66, 46, 34, 0, 0.1);
    head(k, 0, -62);
    k.wash(2, -74, 30, 40, 0, 0.1);
    for (const [x, y, rx, ry] of [[-84, -20, 17, 20], [86, -20, 18, 22], [-60, -42, 12, 15], [61, -42, 12, 16]] as const) domed(k, x, y, rx, ry);
    k.garden(-122, 6, 27, 25);
    domed(k, 128, 6, 22, 24);
    domed(k, 92, 12, 15, 16);
    domed(k, -84, 13, 13, 14);
  },
};
