import { fade, glow, mix, teamColour } from "../../stage/paint";
import type { Ctx, Palette } from "../../stage/types";
import type { PieceId } from "@/lib/domain/arena-live/worlds/bronzes";
import { helmet } from "./diver";
import type { Relics } from "./relics";

/** The crew's own long wooden boat, painted along the side, with its lamp up and what it has brought home on deck. */

export interface BoatLook {
  team: number;
  /** Who is aboard: everyone before and after a dive, one to mind the air pump during it. */
  aboard: number;
  /** Which of them is the player, or -1. */
  mine: number;
  home: PieceId[];
  /** 1 as a net comes in, falling to 0. */
  flare: number;
  /** Arms up. */
  cheer: boolean;
  t: number;
}

export const BOAT_W = 230;
/** Where on deck the lamp hangs, from the middle of the boat. */
const MAST = -68;

function person(ctx: Ctx, pal: Palette, look: BoatLook, i: number, x: number, y: number): void {
  const suit = teamColour(pal, look.team);
  const kind = (i * 7 + look.team * 5) % 6;
  const skin = pal[`skin${((i + look.team) % 3) + 1}`]!;
  const up = look.cheer ? Math.abs(Math.sin(look.t * 5 + i * 1.3)) : 0;
  const top = y - 46 - (i % 4) * 2.4 - up * 5;
  ctx.lineCap = ctx.lineJoin = "round";
  const arm = (side: number) => {
    ctx.strokeStyle = mix(suit, pal.sea4!, 0.22);
    ctx.lineWidth = 6.4;
    ctx.beginPath();
    ctx.moveTo(x + side * 8, top + 13);
    if (look.cheer) {
      ctx.lineTo(x + side * 15, top + 4);
      ctx.lineTo(x + side * (13 + up * 3), top - 10 - up * 7);
    } else {
      ctx.lineTo(x + side * 12, top + 23);
      ctx.lineTo(x + side * 7, top + 31);
    }
    ctx.stroke();
  };
  arm(-1);
  const g = ctx.createLinearGradient(x - 11, 0, x + 11, 0);
  g.addColorStop(0, suit);
  g.addColorStop(1, mix(suit, pal.sea4!, 0.42));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x - 9, top + 10);
  ctx.quadraticCurveTo(x, top + 6, x + 9, top + 10);
  ctx.lineTo(x + 10, y + 6);
  ctx.lineTo(x - 10, y + 6);
  ctx.closePath();
  ctx.fill();
  arm(1);
  // The brass collar their helmet screws on to.
  ctx.fillStyle = pal.bronze2!;
  ctx.beginPath();
  ctx.ellipse(x, top + 10, 9.6, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = skin;
  ctx.fillRect(x - 3, top + 2, 6, 7);
  ctx.beginPath();
  ctx.arc(x, top - 1, 7.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = pal.ink!;
  ctx.beginPath();
  // Hair: a bun, cropped, puffs, a head tie in the crew's colour, a cap, or full.
  if (kind === 0) {
    ctx.arc(x, top - 3, 7.4, Math.PI, 0);
    ctx.arc(x, top - 12.5, 3.6, 0, Math.PI * 2);
  } else if (kind === 1) ctx.arc(x, top - 2.4, 7.5, Math.PI * 1.04, Math.PI * 1.96);
  else if (kind === 2) {
    ctx.arc(x, top - 2.6, 7.4, Math.PI, 0);
    for (const s of [-1, 1]) {
      ctx.moveTo(x + s * 7, top - 8);
      ctx.arc(x + s * 7, top - 8, 3.7, 0, Math.PI * 2);
    }
  } else if (kind === 3) {
    ctx.fillStyle = mix(suit, pal.paper!, 0.45);
    ctx.ellipse(x, top - 5.4, 8.6, 5.6, -0.16, 0, Math.PI * 2);
    ctx.ellipse(x + 5, top - 11, 4.2, 2.6, -0.7, 0, Math.PI * 2);
  } else if (kind === 4) ctx.roundRect(x - 7.6, top - 9.4, 15.2, 6.4, 3);
  else ctx.ellipse(x, top - 4, 9, 7.4, 0, Math.PI * 0.96, Math.PI * 2.04);
  ctx.fill();
  ctx.fillStyle = pal.ink!;
  for (const s of [-1, 1]) ctx.fillRect(x + s * 2.6 - 0.7, top - 1, 1.5, 2);
  if (i !== look.mine) return;
  const by = top - 24 + Math.sin(look.t * 3) * 2;
  ctx.fillStyle = pal.paper!;
  ctx.beginPath();
  ctx.moveTo(x - 6.5, by - 8);
  ctx.lineTo(x + 6.5, by - 8);
  ctx.lineTo(x, by + 1);
  ctx.fill();
}

function pump(ctx: Ctx, pal: Palette, x: number, t: number): void {
  ctx.fillStyle = pal.timber!;
  ctx.fillRect(x - 11, -31, 22, 24);
  ctx.strokeStyle = pal.bronze2!;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(x, -30, 11, 0, Math.PI * 2);
  for (let i = 0; i < 3; i++) {
    const a = t * 2.2 + (i * Math.PI) / 3;
    ctx.moveTo(x - Math.cos(a) * 11, -30 - Math.sin(a) * 11);
    ctx.lineTo(x + Math.cos(a) * 11, -30 + Math.sin(a) * 11);
  }
  ctx.stroke();
}

/** Centred on 0,0 at the waterline, about 230 wide. */
export function drawBoat(ctx: Ctx, look: BoatLook, pal: Palette, relics: Relics): void {
  const colour = teamColour(pal, look.team);
  const half = BOAT_W / 2;
  ctx.save();
  // Mast, lamp and the light it throws.
  ctx.strokeStyle = pal.timber!;
  ctx.lineWidth = 4.4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(MAST, -8);
  ctx.lineTo(MAST - 2, -84);
  ctx.lineTo(MAST + 17, -90);
  ctx.stroke();
  glow(ctx, MAST + 16, -76, 92 + look.flare * 90, pal.lamp!, 0.42 + look.flare * 0.45);
  ctx.strokeStyle = colour;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(MAST - 2, -82);
  ctx.quadraticCurveTo(-half * 0.95, -46, -half - 6, -36);
  ctx.stroke();

  const n = look.aboard;
  const back = n > 9 ? Math.ceil(n / 2) : 0;
  const front = n - back;
  const row = (from: number, count: number, y: number) => {
    const room = n === 1 ? 0 : 138;
    const gap = Math.min(25, room / Math.max(1, count - 1));
    for (let i = 0; i < count; i++) person(ctx, pal, look, from + i, 22 - ((count - 1) * gap) / 2 + i * gap + (y < -12 ? gap / 2 : 0), y);
  };
  if (n === 1 && !look.cheer) {
    person(ctx, pal, look, 0, -44, -8);
    pump(ctx, pal, -22, look.t);
  } else {
    row(front, back, -20);
    row(0, front, -8);
  }
  // The best of what is home, greatest in the middle.
  const best = look.home.slice(0, n > 1 ? 7 : 5);
  const gap = Math.min(31, 128 / Math.max(1, best.length));
  best.map((id, i) => ({ id, i })).reverse().forEach(({ id, i }) => {
    const off = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * gap;
    relics.draw(ctx, id, 34 + off, -4, 0.52 - Math.min(0.14, i * 0.025));
  });

  // The hull: planked, banded in the crew's colour, high at both ends.
  const hull = new Path2D("M-124 -40C-104 -18 -84 -11 -60 -10L62 -10C88 -11 108 -19 126 -44C122 -8 98 14 66 17L-62 17C-96 15 -120 -6 -124 -40Z");
  const wood = ctx.createLinearGradient(0, -20, 0, 18);
  wood.addColorStop(0, mix(pal.timber!, pal.lamp!, 0.28));
  wood.addColorStop(0.5, pal.timber!);
  wood.addColorStop(1, mix(pal.timber!, pal.sea4!, 0.6));
  ctx.fillStyle = wood;
  ctx.fill(hull);
  ctx.save();
  ctx.clip(hull);
  ctx.strokeStyle = colour;
  ctx.lineWidth = 9;
  const band = new Path2D("M-126 -31C-104 -8 -84 -1 -60 -1L62 -1C88 -1 108 -9 128 -35");
  ctx.stroke(band);
  ctx.strokeStyle = pal.paper!;
  ctx.lineWidth = 4.6;
  ctx.setLineDash([4.6, 8]);
  ctx.stroke(band);
  ctx.setLineDash([]);
  ctx.strokeStyle = fade(pal.sea4!, 0.45);
  ctx.lineWidth = 1.2;
  ctx.stroke(new Path2D("M-120 -16C-100 4 -80 9 -60 9L64 9C90 8 110 -2 124 -22"));
  ctx.restore();
  ctx.strokeStyle = mix(pal.timber!, pal.lamp!, 0.5);
  ctx.lineWidth = 2.6;
  ctx.stroke(new Path2D("M-124 -40C-104 -18 -84 -11 -60 -10L62 -10C88 -11 108 -19 126 -44"));
  if (n > 1) {
    ctx.save();
    ctx.translate(98, -34);
    ctx.scale(0.6, 0.6);
    helmet(ctx, pal, null);
    ctx.restore();
  }
  ctx.fillStyle = pal.lamp!;
  ctx.strokeStyle = pal.bronze!;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(MAST + 11, -84, 10, 14, 3);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
