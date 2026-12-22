import { PIECES, type PieceId } from "@/lib/domain/arena-live/worlds/bronzes";
import { fade, makeCanvas, mix } from "../../stage/paint";
import type { Ctx, Palette } from "../../stage/types";
import { BEASTS } from "./beasts";
import { Cast } from "./cast";
import { HEADS } from "./heads";
import { THINGS } from "./things";

const DRAWN = { ...HEADS, ...BEASTS, ...THINGS };

/** How much room one piece is given, in its own units: it stands on the middle of the bottom edge. */
const BOX = { w: 116, h: 136, foot: 6 };

interface Relic {
  lit: HTMLCanvasElement;
  dark: HTMLCanvasElement;
}

/** Every bronze painted once in full light, and once as the shape it makes in the dark. */
export class Relics {
  private made = new Map<PieceId, Relic>();

  constructor(private pal: Palette, private scale: number) {}

  private get(id: PieceId): Relic {
    const was = this.made.get(id);
    if (was) return was;
    const lit = makeCanvas(BOX.w, BOX.h, this.scale);
    lit.ctx.translate(BOX.w / 2, BOX.h - BOX.foot);
    DRAWN[id]!(new Cast(lit.ctx, this.pal));
    const dark = makeCanvas(BOX.w, BOX.h, this.scale);
    dark.ctx.drawImage(lit.canvas, 0, 0, BOX.w, BOX.h);
    dark.ctx.globalCompositeOperation = "source-atop";
    dark.ctx.fillStyle = fade(mix(this.pal.sea4!, this.pal.sea3!, 0.75), 0.72);
    dark.ctx.fillRect(0, 0, BOX.w, BOX.h);
    const relic = { lit: lit.canvas, dark: dark.canvas };
    this.made.set(id, relic);
    return relic;
  }

  /** Standing on x, y. `s` is its size: about 100 units tall at 1. */
  draw(ctx: Ctx, id: PieceId, x: number, y: number, s: number, how: "lit" | "dark" = "lit", turn = 0): void {
    const sprite = this.get(id)[how];
    if (!turn) return ctx.drawImage(sprite, x - (BOX.w / 2) * s, y - (BOX.h - BOX.foot) * s, BOX.w * s, BOX.h * s);
    ctx.save();
    ctx.translate(x, y - 45 * s);
    ctx.rotate(turn);
    ctx.drawImage(sprite, (-BOX.w / 2) * s, (45 - BOX.h + BOX.foot) * s, BOX.w * s, BOX.h * s);
    ctx.restore();
  }
}

/** Greater pieces are drawn larger. */
export function sizeOf(id: PieceId): number {
  return 0.62 + PIECES[id].depth * 0.075;
}
