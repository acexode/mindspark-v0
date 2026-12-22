import { clamp, glow } from "../../stage/paint";
import type { Ctx, Palette } from "../../stage/types";
import type { Beams } from "./beam";
import type { Crew } from "./crew";
import { LAMP } from "./diver";
import { shelfX, shelfY, type Layout } from "./layout";
import { glint } from "./net";
import { sizeOf, type Relics } from "./relics";
import type { Backdrop } from "./sea";

/** What a painter needs to know about the scene it is painting into. */
export interface Look {
  l: Layout;
  t: number;
  pal: Palette;
  relics: Relics;
}

/** The bronzes waiting on their shelves: shapes in the dark, with a glint now and then to be steered by. */
export function drawFinds(ctx: Ctx, { l, t, pal, relics }: Look, c: Crew): void {
  c.finds.forEach((id, i) => {
    if (gone(c, i)) return;
    const [x, y, s] = [shelfX(l, c.team), shelfY(l, i + 1), sizeOf(id) * l.s];
    ctx.globalAlpha = (1 - i * 0.085) * (i === Math.round(c.depth) - 1 ? c.fresh : 1);
    relics.draw(ctx, id, x, y + 1, s, "dark");
    ctx.globalAlpha = 1;
    const spark = Math.sin(t * 0.7 + i * 2.3 + c.team * 1.1) ** 12;
    glint(ctx, x - 8 * s, y - 52 * s, 13 * l.s, pal.bronze2!, spark * 0.9);
  });
}

/** The piece being lifted is no longer on its shelf. */
function gone(c: Crew, i: number): boolean {
  return c.part("lift") > 0.26 && Math.round(c.depth) === i + 1;
}

/** The lead diver's lamp: it finds the bronze on their shelf, wanders off it and comes back. */
export function drawLamp(ctx: Ctx, { l, t, pal, relics }: Look, c: Crew, beams: Beams, back: Backdrop): void {
  const at = c.at(l, t);
  const [x, y] = [at.x + (LAMP.x + 6) * l.s * 0.86, at.y + LAMP.y * l.s];
  const d = Math.max(1, Math.min(5, Math.round(c.depth)));
  const aim = Math.atan2(shelfY(l, d) - 34 * l.s - y, shelfX(l, c.team) + 20 * l.s - x);
  const scared = c.part("taken") > 0.1 && c.part("taken") < 0.8;
  const sweep = c.part("lift") > 0 ? 0 : Math.sin(t * 0.55 + c.team * 1.7) * 0.34 + Math.sin(t * 0.23 + c.team) * 0.12;
  const flicker = scared ? 0.35 + 0.65 * Math.abs(Math.sin(t * 17) * Math.sin(t * 7.3)) : 1;
  beams.shine(ctx, back, x, y, scared ? aim + 0.45 : aim + sweep, flicker, (b) => {
    c.finds.forEach((id, i) => {
      if (Math.abs(i + 1 - d) > 1 || gone(c, i)) return;
      b.globalAlpha = i === d - 1 ? c.fresh : 1;
      relics.draw(b, id, shelfX(l, c.team), shelfY(l, i + 1) + 1, sizeOf(id) * l.s, "lit");
      b.globalAlpha = 1;
    });
  });
  glow(ctx, x, y, 34 * l.s, pal.lamp!, 0.75 * flicker);
  // The bronze answers when the beam crosses it.
  const id = c.finds[d - 1];
  if (!id || gone(c, d - 1)) return;
  const near = clamp(1 - Math.abs(sweep) / 0.24) * c.fresh * flicker;
  const [gx, gy, s] = [shelfX(l, c.team), shelfY(l, d), sizeOf(id) * l.s];
  glint(ctx, gx - 12 * s, gy - 74 * s, 24 * l.s * near, pal.lamp!, near);
  glint(ctx, gx + 14 * s, gy - 36 * s, 13 * l.s * near, pal.lamp!, near * (0.5 + 0.5 * Math.sin(t * 6)));
}
