import type { PieceId } from "@/lib/domain/arena-live/worlds/bronzes";
import { fade, glow } from "../../stage/paint";
import type { Ctx, Palette } from "../../stage/types";
import { glint } from "./net";
import type { Relics } from "./relics";

/** The winners' greatest piece, held up in the light for everyone to see. */
export function drawPrize(ctx: Ctx, pal: Palette, relics: Relics, id: PieceId, x: number, y: number, boat: number, t: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalCompositeOperation = "lighter";
  glow(ctx, 0, 0, 190 * boat, pal.bronze2!, 0.55);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + t * 0.12;
    const half = 0.035 + (i % 3) * 0.022;
    const g = ctx.createRadialGradient(0, 0, 20, 0, 0, 170 * boat);
    g.addColorStop(0, fade(pal.lamp!, 0.34));
    g.addColorStop(0.5, fade(pal.lamp!, 0.12));
    g.addColorStop(1, fade(pal.lamp!, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 170 * boat, a - half, a + half);
    ctx.fill();
  }
  ctx.restore();
  const s = 0.88 * boat;
  relics.draw(ctx, id, x, y + 46 * s, s, "lit");
  glint(ctx, x - 16 * s, y - 24 * s, 26 * s * (0.7 + 0.3 * Math.sin(t * 2.4)), pal.lamp!, 0.95);
  glint(ctx, x + 22 * s, y + 14 * s, 16 * s * Math.abs(Math.sin(t * 1.7)), pal.lamp!, 0.9);
}
