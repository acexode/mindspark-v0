import { fade, makeCanvas, mix, teamColour } from "../../stage/paint";
import type { Ctx, Palette } from "../../stage/types";

/** Divers in heavy dress: brass helmet, canvas suit in the crew's colour, lead boots, and a lamp held out in front. */

/** Where the lamp is, from the middle of the diver, in the diver's own units (about 100 tall). */
export const LAMP = { x: 45, y: -2 };
const BOX = 150;

function brass(ctx: Ctx, pal: Palette, x0: number, y0: number, x1: number, y1: number): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, mix(pal.bronze2!, pal.lamp!, 0.5));
  g.addColorStop(0.45, pal.bronze2!);
  g.addColorStop(0.8, pal.bronze!);
  g.addColorStop(1, mix(pal.bronze!, pal.sea4!, 0.6));
  return g;
}

function limb(ctx: Ctx, points: Array<[number, number]>, width: number, colour: string): void {
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
}

/** The helmet and its collar, centred on 0,0. Also worn, or set down, on the boats. */
export function helmet(ctx: Ctx, pal: Palette, skin: string | null): void {
  const dark = mix(pal.bronze!, pal.sea4!, 0.75);
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = dark;
  ctx.fillStyle = brass(ctx, pal, -18, 12, 20, 26);
  ctx.beginPath();
  ctx.moveTo(-13, 11);
  ctx.quadraticCurveTo(0, 17, 13, 11);
  ctx.lineTo(23, 22);
  ctx.quadraticCurveTo(0, 32, -23, 22);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = brass(ctx, pal, -12, -18, 12, 18);
  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  const port = (x: number, y: number, r: number, squash: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(squash, 1);
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.arc(0, 0, r + 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.bronze2!;
    ctx.beginPath();
    ctx.arc(0, 0, r + 1.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = skin ? mix(pal.sea2!, pal.sea4!, 0.2) : pal.sea4!;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.clip();
    if (skin && r > 6) {
      ctx.fillStyle = skin;
      ctx.beginPath();
      ctx.ellipse(0.5, 2, r * 0.68, r * 0.86, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pal.ink!;
      ctx.fillRect(-2.6, -0.4, 1.9, 2.3);
      ctx.fillRect(2.6, -0.4, 1.9, 2.3);
    }
    ctx.fillStyle = fade(pal.foam!, 0.5);
    ctx.beginPath();
    ctx.ellipse(-r * 0.42, -r * 0.5, r * 0.42, r * 0.2, -0.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.restore();
  };
  port(6, 0, 9.4, 0.86);
  port(-12.6, -1, 4.4, 0.55);
  ctx.fillStyle = dark;
  for (const [x, y] of [[-15, 21], [-6, 24.4], [6, 24.4], [15, 21]] as const) {
    ctx.beginPath();
    ctx.arc(x, y, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = brass(ctx, pal, -6, -24, 6, -16);
  ctx.beginPath();
  ctx.roundRect(-6, -22.5, 11, 6, 2);
  ctx.fill();
  ctx.stroke();
}

function body(ctx: Ctx, pal: Palette, team: number, skin: string): void {
  const suit = teamColour(pal, team);
  const shade = mix(suit, pal.sea4!, 0.45);
  ctx.lineCap = ctx.lineJoin = "round";
  // The arm behind, holding the line; then the body, then the arm with the lamp.
  limb(ctx, [[-4, 0], [-17, -11], [-9, -26]], 10, shade);
  const g = ctx.createLinearGradient(-20, -8, 18, 24);
  g.addColorStop(0, shade);
  g.addColorStop(0.4, suit);
  g.addColorStop(0.75, mix(suit, pal.paper!, 0.2));
  g.addColorStop(1, shade);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-14, -10);
  ctx.bezierCurveTo(-26, 6, -30, 22, -24, 33);
  ctx.quadraticCurveTo(-10, 40, 3, 31);
  ctx.bezierCurveTo(16, 18, 20, 4, 16, -8);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = fade(shade, 0.8);
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-21, 12);
  ctx.quadraticCurveTo(-6, 21, 13, 11);
  ctx.moveTo(-12, 0);
  ctx.quadraticCurveTo(-15, 10, -13, 22);
  ctx.stroke();
  limb(ctx, [[-25, 24], [4, 28]], 6.4, mix(pal.timber!, pal.sea4!, 0.35));
  ctx.fillStyle = pal.bronze2!;
  ctx.fillRect(-12, 23, 8, 7);
  limb(ctx, [[8, 3], [22, 11], [36, 2]], 10.5, suit);
  limb(ctx, [[31, 5], [37, 1]], 11, mix(suit, pal.paper!, 0.3));
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(39, 0, 5, 0, Math.PI * 2);
  ctx.fill();
  // The lamp.
  ctx.save();
  ctx.translate(40, -2);
  ctx.fillStyle = brass(ctx, pal, 0, -8, 0, 8);
  ctx.beginPath();
  ctx.moveTo(-4, -4);
  ctx.lineTo(7, -8.5);
  ctx.lineTo(7, 8.5);
  ctx.lineTo(-4, 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = pal.lamp!;
  ctx.beginPath();
  ctx.ellipse(7, 0, 2.6, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.translate(4, -24);
  ctx.rotate(0.12);
  helmet(ctx, pal, skin);
  ctx.restore();
}

/** Drawn hanging from 0,0. */
function leg(ctx: Ctx, pal: Palette, team: number, k: number): void {
  const suit = mix(teamColour(pal, team), pal.sea4!, k);
  ctx.lineCap = ctx.lineJoin = "round";
  limb(ctx, [[0, 0], [-7, 17], [-17, 31]], 12, suit);
  limb(ctx, [[-13, 26], [-18, 33]], 13, mix(suit, pal.sea4!, 0.25));
  ctx.save();
  ctx.translate(-19, 34);
  ctx.rotate(0.75);
  ctx.fillStyle = mix(pal.wreck!, pal.paper!, 0.22);
  ctx.beginPath();
  ctx.roundRect(-7, -4, 21, 11, 4);
  ctx.fill();
  ctx.fillStyle = pal.bronze!;
  ctx.fillRect(8, -4, 6, 11);
  ctx.restore();
}

export class Divers {
  private sprites = new Map<string, HTMLCanvasElement>();

  constructor(private pal: Palette, private scale: number) {}

  private sprite(key: string, paint: (ctx: Ctx) => void): HTMLCanvasElement {
    const was = this.sprites.get(key);
    if (was) return was;
    const { canvas, ctx } = makeCanvas(BOX, BOX, this.scale);
    ctx.translate(BOX / 2, BOX / 2);
    paint(ctx);
    this.sprites.set(key, canvas);
    return canvas;
  }

  /** One diver round x, y, facing right, about 100 * s tall. */
  draw(ctx: Ctx, team: number, who: number, x: number, y: number, s: number, t: number, effort: number, tilt = 0): void {
    const skin = this.pal[`skin${(who % 3) + 1}`]!;
    const up = this.sprite(`b${team}:${who % 3}`, (c) => body(c, this.pal, team, skin));
    const kick = Math.sin(t * (1.7 + effort * 3) + who * 2.1) * (0.16 + effort * 0.3);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.rotate(tilt + Math.sin(t * 0.8 + who) * 0.05);
    for (const [lx, a, k] of [[-10, -kick - 0.12, 0.42], [-15, kick, 0.12]] as const) {
      ctx.save();
      ctx.translate(lx, 30);
      ctx.rotate(a);
      ctx.drawImage(this.sprite(`l${team}:${k}`, (c) => leg(c, this.pal, team, k)), -BOX / 2, -BOX / 2, BOX, BOX);
      ctx.restore();
    }
    ctx.drawImage(up, -BOX / 2, -BOX / 2, BOX, BOX);
    ctx.restore();
  }
}
