import { fade, glow, mix, teamColour } from "../../stage/paint";
import type { Ctx, Palette } from "../../stage/types";

export interface CanoeLook {
  team: number;
  /** People paddling, at most SEATS shown. */
  crew: number;
  /** Which seat is the player's own, or -1. */
  mine: number;
  /** 0 to 1 round the stroke. */
  phase: number;
  /** How hard they are pulling, 0 to 1. */
  effort: number;
  /** The beat of the drum, 1 as it lands and falling. */
  beat: number;
  /** Bow up, in radians. */
  pitch: number;
  t: number;
}

export const SEATS = 8;
export const HULL = 250;

/** A carved figurehead for each crew, drawn from the bow at 0,0 looking right. */
const HEADS: Array<(ctx: Ctx) => void> = [
  // Kingfisher: crest and a long bill.
  (ctx) => {
    ctx.moveTo(-10, 4);
    ctx.quadraticCurveTo(-14, -16, -2, -24);
    ctx.lineTo(-10, -34);
    ctx.lineTo(2, -29);
    ctx.quadraticCurveTo(12, -28, 14, -20);
    ctx.lineTo(40, -15);
    ctx.lineTo(13, -12);
    ctx.quadraticCurveTo(8, -4, 4, 6);
  },
  // Crocodile: a long jaw with teeth.
  (ctx) => {
    ctx.moveTo(-12, 4);
    ctx.quadraticCurveTo(-10, -20, 2, -22);
    ctx.quadraticCurveTo(6, -30, 12, -21);
    ctx.lineTo(40, -17);
    ctx.quadraticCurveTo(46, -15, 42, -11);
    for (let x = 40; x > 14; x -= 6) {
      ctx.lineTo(x - 2, -7);
      ctx.lineTo(x - 5, -11);
    }
    ctx.lineTo(38, -4);
    ctx.lineTo(10, 1);
    ctx.lineTo(2, 8);
  },
  // Manatee: round and mild.
  (ctx) => {
    ctx.moveTo(-14, 5);
    ctx.quadraticCurveTo(-16, -22, 4, -27);
    ctx.quadraticCurveTo(24, -29, 28, -15);
    ctx.quadraticCurveTo(31, -4, 20, -2);
    ctx.quadraticCurveTo(10, 0, 4, 8);
  },
  // Hornbill: the great bill with its casque.
  (ctx) => {
    ctx.moveTo(-10, 5);
    ctx.quadraticCurveTo(-13, -20, 0, -27);
    ctx.quadraticCurveTo(10, -42, 27, -31);
    ctx.lineTo(18, -26);
    ctx.quadraticCurveTo(36, -24, 38, -4);
    ctx.quadraticCurveTo(24, -15, 11, -12);
    ctx.quadraticCurveTo(6, -4, 4, 7);
  },
];

function limb(ctx: Ctx, points: Array<[number, number]>, width: number, colour: string): void {
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
}

function paddler(ctx: Ctx, x: number, look: CanoeLook, seat: number, pal: Palette): void {
  const colour = teamColour(pal, look.team);
  const skin = pal[`skin${(seat % 3) + 1}`]!;
  // A small lag down the boat, the way a stroke travels through a crew.
  const a = (look.phase - seat * 0.012) * Math.PI * 2;
  const pull = Math.cos(a) * (0.55 + look.effort * 0.45);
  const [hip, shoulderX, shoulderY] = [-3, x + 3 + pull * 9, -24 + Math.abs(pull) * 2];
  const mine = seat === look.mine;
  limb(ctx, [[x, hip], [shoulderX, shoulderY]], 11, mine ? mix(colour, pal.paper!, 0.35) : colour);
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(shoulderX + 3 + pull * 2, shoulderY - 10, 6.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.arc(shoulderX + 3 + pull * 2, shoulderY - 11.5, 6.6, Math.PI * 1.02, Math.PI * 1.98);
  ctx.fill();
  // The paddle: in the water while pulling back, clear of it on the way forward.
  const dip = Math.max(0, -Math.sin(a));
  const [gripX, gripY] = [shoulderX + 11 + pull * 7, shoulderY + 3 - (1 - dip) * 6];
  const [bladeX, bladeY] = [x + 13 + pull * 20, 13 + dip * 9 - (1 - dip) * 8];
  limb(ctx, [[gripX - 2, gripY - 8], [bladeX, bladeY]], 2.6, pal.paddle!);
  ctx.save();
  ctx.translate(bladeX, bladeY);
  ctx.rotate(Math.atan2(bladeY - gripY, bladeX - gripX) - Math.PI / 2);
  ctx.fillStyle = pal.paddle!;
  ctx.beginPath();
  ctx.ellipse(0, 5, 4.4, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = colour;
  ctx.fillRect(-4, 3, 8, 2.4);
  ctx.restore();
  limb(ctx, [[shoulderX, shoulderY + 1], [gripX, gripY]], 4, skin);
  limb(ctx, [[shoulderX, shoulderY + 3], [gripX + (bladeX - gripX) * 0.45, gripY + (bladeY - gripY) * 0.45]], 4, skin);
  if (mine) {
    const y = shoulderY - 27 + Math.sin(look.t * 3) * 2;
    ctx.fillStyle = pal.paper!;
    ctx.beginPath();
    ctx.moveTo(shoulderX - 3, y - 6);
    ctx.lineTo(shoulderX + 9, y - 6);
    ctx.lineTo(shoulderX + 3, y + 2);
    ctx.fill();
  }
}

function drummer(ctx: Ctx, look: CanoeLook, pal: Palette): void {
  const x = -HULL * 0.36;
  const hit = look.beat;
  limb(ctx, [[x - 4, -8], [x - 2, -32]], 10, pal.cloth!);
  ctx.fillStyle = pal.skin2!;
  ctx.beginPath();
  ctx.arc(x, -43, 6.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = pal.cloth!;
  ctx.fillRect(x - 6.5, -50, 13, 5);
  ctx.fillStyle = pal.wood2!;
  ctx.beginPath();
  ctx.moveTo(x + 9, -21);
  ctx.lineTo(x + 25, -21);
  ctx.lineTo(x + 20, -4);
  ctx.lineTo(x + 14, -4);
  ctx.fill();
  ctx.fillStyle = pal.paper!;
  ctx.beginPath();
  ctx.ellipse(x + 17, -21, 8.4, 2.8, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const side of [0, 1]) {
    const up = side ? hit : 1 - hit;
    limb(ctx, [[x, -30], [x + 9, -30 - up * 7], [x + 16 + side * 3, -23 - up * 13]], 3.6, pal.skin2!);
  }
  if (hit > 0.05) glow(ctx, x + 17, -21, 26, teamColour(pal, look.team), hit * 0.8);
}

/** One canoe with its crew, centred on 0,0 at the waterline, about 300 wide. */
export function drawCanoe(ctx: Ctx, look: CanoeLook, pal: Palette): void {
  const colour = teamColour(pal, look.team);
  const half = HULL / 2;
  ctx.save();
  ctx.rotate(-look.pitch);
  ctx.lineCap = ctx.lineJoin = "round";

  // The pennant at the stern.
  limb(ctx, [[-half + 4, -8], [-half - 6, -66]], 2.4, pal.wood2!);
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(-half - 6, -66);
  for (let i = 0; i <= 8; i++) ctx.lineTo(-half - 6 - i * 6.4, -66 + Math.sin(look.t * 6 - i * 0.8) * (1 + i * 0.45) + i * 0.7);
  for (let i = 8; i >= 0; i--) ctx.lineTo(-half - 6 - i * 6.4, -48 + Math.sin(look.t * 6 - i * 0.8) * (1 + i * 0.45) - i * 0.9);
  ctx.fill();

  drummer(ctx, look, pal);
  const seats = Math.min(SEATS, Math.max(1, look.crew));
  const gap = Math.min(27, 190 / seats);
  const first = half - 52 - (seats - 1) * gap;
  for (let i = 0; i < seats; i++) paddler(ctx, Math.max(-half + 72, first) + i * gap, look, i, pal);

  // The hull, over everyone's legs.
  const hull = new Path2D();
  hull.moveTo(-half - 10, -17);
  hull.quadraticCurveTo(-half + 22, 0, -half + 60, -1);
  hull.lineTo(half - 60, -1);
  hull.quadraticCurveTo(half - 20, -1, half + 12, -20);
  hull.quadraticCurveTo(half - 2, 14, half - 46, 15);
  hull.lineTo(-half + 48, 15);
  hull.quadraticCurveTo(-half + 6, 14, -half - 10, -17);
  const wood = ctx.createLinearGradient(0, -14, 0, 16);
  wood.addColorStop(0, pal.wood2!);
  wood.addColorStop(0.45, pal.wood!);
  wood.addColorStop(1, pal.near!);
  ctx.fillStyle = wood;
  ctx.fill(hull);
  ctx.save();
  ctx.clip(hull);
  for (let x = -half + 34; x < half - 30; x += 15) {
    ctx.fillStyle = Math.round((x + half) / 15) % 2 ? colour : pal.paper!;
    ctx.beginPath();
    ctx.moveTo(x, 9);
    ctx.lineTo(x + 7.5, 1.5);
    ctx.lineTo(x + 15, 9);
    ctx.fill();
  }
  ctx.fillStyle = fade(pal.paper!, 0.5);
  ctx.fillRect(-half, -1.6, HULL, 1.8);
  ctx.restore();

  ctx.save();
  ctx.translate(half + 6, -15);
  ctx.fillStyle = colour;
  ctx.beginPath();
  HEADS[look.team % 4]!(ctx);
  ctx.fill();
  ctx.fillStyle = pal.near!;
  ctx.beginPath();
  ctx.arc(4, -19, 2.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.restore();
}
