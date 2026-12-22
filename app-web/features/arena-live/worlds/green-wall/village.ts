import { fade, makeCanvas, mix, teamColour } from "../../stage/paint";
import type { Ctx, Palette } from "../../stage/types";
import { silhouette, type Sprite } from "./trees";

/** The villages themselves, and the people who live in them. */

const BOX = { w: 190, h: 150, fx: 95, fy: 104 };

/** One round house: a painted wall, a door, and a thatched roof with the sun on its left. */
function house(ctx: Ctx, x: number, y: number, s: number, colour: string, pal: Palette): void {
  const wall = pal.dust!;
  const g = ctx.createLinearGradient(x - s, 0, x + s, 0);
  g.addColorStop(0, wall);
  g.addColorStop(1, mix(pal.sand3!, pal.shade!, 0.25));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x - s * 0.74, y - s * 0.8);
  ctx.lineTo(x - s * 0.78, y);
  ctx.quadraticCurveTo(x, y + s * 0.34, x + s * 0.78, y);
  ctx.lineTo(x + s * 0.74, y - s * 0.8);
  ctx.fill();
  // A painted band of triangles in the village's colour.
  ctx.fillStyle = colour;
  for (let i = -3; i < 3; i++) {
    const [a, b] = [i * 0.25 + 0.02, i * 0.25 + 0.24];
    const dip = (k: number) => y + s * (0.17 * (1 - k * k * 1.6));
    ctx.beginPath();
    ctx.moveTo(x + a * s, dip(a) - s * 0.04);
    ctx.lineTo(x + ((a + b) / 2) * s, dip((a + b) / 2) - s * 0.36);
    ctx.lineTo(x + b * s, dip(b) - s * 0.04);
    ctx.fill();
  }
  ctx.fillStyle = pal.shade!;
  ctx.beginPath();
  ctx.moveTo(x - s * 0.17, y + s * 0.17);
  ctx.lineTo(x - s * 0.17, y - s * 0.34);
  ctx.quadraticCurveTo(x, y - s * 0.62, x + s * 0.17, y - s * 0.34);
  ctx.lineTo(x + s * 0.17, y + s * 0.17);
  ctx.fill();
  const peak = y - s * 1.72;
  const cone = (from: number, to: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(x, peak);
    ctx.lineTo(x + from * s, y - s * 0.72 + s * 0.2 * (1 - from * from));
    ctx.quadraticCurveTo(x + ((from + to) / 2) * s, y - s * 0.72 + s * 0.32 * (1 - ((from + to) / 2) ** 2), x + to * s, y - s * 0.72 + s * 0.2 * (1 - to * to));
    ctx.fill();
  };
  cone(-1.02, 1.02, pal.sand3!);
  cone(-1.02, -0.2, pal.sand1!);
  cone(0.42, 1.02, mix(pal.sand4!, pal.shade!, 0.2));
  ctx.strokeStyle = fade(pal.shade!, 0.3);
  ctx.lineWidth = 1;
  for (let i = -4; i <= 4; i++) {
    ctx.beginPath();
    ctx.moveTo(x, peak + 4);
    ctx.lineTo(x + i * 0.23 * s, y - s * 0.62 + s * 0.14 * (1 - (i / 4.4) ** 2));
    ctx.stroke();
  }
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.arc(x, peak, s * 0.13, 0, Math.PI * 2);
  ctx.fill();
}

/** Three houses round a yard, one of each village's colour. Heights here are in units of a hexagon's side. */
export function buildVillages(pal: Palette, unit: number, scale: number): Sprite[] {
  return [0, 1, 2, 3].map((team) => {
    const { canvas, ctx } = makeCanvas(BOX.w, BOX.h, (unit * scale) / 100);
    const colour = teamColour(pal, team);
    ctx.fillStyle = fade(pal.sand2!, 0.95);
    ctx.beginPath();
    ctx.ellipse(95, 104, 70, 36, 0, 0, Math.PI * 2);
    ctx.fill();
    house(ctx, 126, 82, 28, colour, pal);
    house(ctx, 62, 90, 35, colour, pal);
    house(ctx, 120, 124, 27, colour, pal);
    return { canvas, shade: silhouette(canvas, pal.shade!), w: BOX.w / 100, h: BOX.h / 100, fx: BOX.fx / 100, fy: BOX.fy / 100 };
  });
}

/** A pennant on a tall pole, lifting in the wind from the west. */
export function flag(ctx: Ctx, x: number, y: number, s: number, colour: string, t: number, pal: Palette, tall = 1.75): void {
  const top = y - s * tall;
  ctx.strokeStyle = pal.shade!;
  ctx.lineWidth = Math.max(1.5, s * 0.055);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, top);
  ctx.stroke();
  const wave = (k: number) => Math.sin(t * 5 - k * 5) * s * 0.06 * k;
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(x, top);
  for (let i = 1; i <= 6; i++) ctx.lineTo(x + (i / 6) * s * 0.95, top + s * 0.05 * (i / 6) + wave(i / 6));
  ctx.lineTo(x + s * 0.72, top + s * 0.24 + wave(0.75));
  for (let i = 6; i >= 0; i--) ctx.lineTo(x + (i / 6) * s * 0.95, top + s * (0.46 - 0.06 * (i / 6)) + wave(i / 6));
  ctx.fill();
}

export interface Doing {
  /** 0 to 1 through a step; still when 0. */
  stride: number;
  /** Facing east or west. */
  way: 1 | -1;
  /** 0 to 1: bent to the ground, planting. */
  dig: number;
  /** Arms up. */
  cheer: number;
}

/** One small planter with a hoe over the shoulder. `s` is the height of a person. */
export function person(ctx: Ctx, x: number, y: number, s: number, cloth: string, skin: string, d: Doing, pal: Palette): void {
  const swing = Math.sin(d.stride * Math.PI * 2) * 0.13;
  ctx.fillStyle = fade(pal.shade!, 0.3);
  ctx.beginPath();
  ctx.ellipse(x + s * 0.3, y + s * 0.05, s * 0.44, s * 0.1, 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(x, y - Math.abs(swing) * s * 0.3 - d.cheer * s * 0.12);
  ctx.scale(d.way * s, s);
  ctx.lineCap = "round";
  ctx.strokeStyle = skin;
  ctx.lineWidth = 0.1;
  ctx.beginPath();
  ctx.moveTo(-0.05, -0.3);
  ctx.lineTo(-0.06 - swing, 0);
  ctx.moveTo(0.05, -0.3);
  ctx.lineTo(0.06 + swing, 0);
  ctx.stroke();
  ctx.rotate(d.dig * 0.75);
  ctx.fillStyle = cloth;
  ctx.beginPath();
  ctx.moveTo(-0.13, -0.72);
  ctx.quadraticCurveTo(0, -0.8, 0.13, -0.72);
  ctx.lineTo(0.2, -0.22);
  ctx.quadraticCurveTo(0, -0.14, -0.2, -0.22);
  ctx.fill();
  ctx.beginPath();
  if (d.cheer > 0.1) {
    ctx.moveTo(-0.11, -0.66);
    ctx.lineTo(-0.27, -1);
    ctx.moveTo(0.11, -0.66);
    ctx.lineTo(0.27, -1.02);
  } else {
    ctx.moveTo(0.08, -0.64);
    ctx.lineTo(0.25, -0.44 + swing);
  }
  ctx.stroke();
  if (d.cheer <= 0.1) {
    ctx.strokeStyle = pal.soil!;
    ctx.lineWidth = 0.055;
    ctx.beginPath();
    ctx.moveTo(0.3, -0.34);
    ctx.lineTo(-0.2, -1.02);
    ctx.lineTo(-0.34, -0.9);
    ctx.stroke();
  }
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(0, -0.88, 0.14, 0, Math.PI * 2);
  ctx.fill();
  // A cap or a wrap in the village's colour, so nobody is just a dot of brown.
  ctx.fillStyle = cloth;
  ctx.beginPath();
  ctx.arc(0, -0.91, 0.15, Math.PI, 0);
  ctx.fill();
  ctx.restore();
}
