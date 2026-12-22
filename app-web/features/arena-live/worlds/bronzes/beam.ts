import { clamp, fade, makeCanvas } from "../../stage/paint";
import type { Ctx, Palette } from "../../stage/types";
import type { Backdrop } from "./sea";

/** Half the width of a beam, in radians. */
const SPREAD = 0.4;
/** A beam is worked out at this share of full size: it is all soft edges, and there are up to four of them. */
const K = 0.7;
/** How far the picture reaches behind the lamp and to either side of it, as shares of the beam's length. */
const BEHIND = 0.34;
const ASIDE = 0.9;

/**
 * The lamps. A beam is a window on to the lit sea: the lit picture is cut to a soft cone and laid over the dark one,
 * so whatever a lamp crosses is seen in its own colours and everything else stays dark.
 */
export class Beams {
  private mask: HTMLCanvasElement;
  private box: { canvas: HTMLCanvasElement; ctx: Ctx };
  private w: number;
  private h: number;

  constructor(private pal: Palette, readonly reach: number) {
    this.w = reach * (1 + BEHIND);
    this.h = reach * ASIDE * 2;
    this.box = makeCanvas(this.w, this.h, K);
    const { canvas, ctx } = makeCanvas(reach * 2, reach * 2, K);
    ctx.translate(reach, reach);
    const along = ctx.createRadialGradient(0, 0, reach * 0.04, 0, 0, reach);
    for (const [at, strength] of [[0, 0.55], [0.45, 0.38], [0.72, 0.15], [0.88, 0.034], [1, 0]] as const) along.addColorStop(at, fade(pal.lamp!, strength));
    ctx.fillStyle = along;
    // Cones laid over each other, so that the edges are soft.
    for (let i = 0; i < 9; i++) {
      const half = SPREAD * (0.5 + i * 0.085);
      ctx.beginPath();
      ctx.moveTo(-reach * 0.02, 0);
      ctx.arc(0, 0, reach, -half, half);
      ctx.fill();
    }
    // The water round the lamp itself is lit too.
    const near = ctx.createRadialGradient(0, 0, 0, 0, 0, reach * BEHIND);
    near.addColorStop(0, fade(pal.lamp!, 0.7));
    near.addColorStop(1, fade(pal.lamp!, 0));
    ctx.fillStyle = near;
    ctx.fillRect(-reach, -reach, reach * 2, reach * 2);
    this.mask = canvas;
  }

  /** Lights what is in front of x, y. `more` draws anything else to be seen in the light, in the same coordinates. */
  shine(ctx: Ctx, back: Backdrop, x: number, y: number, angle: number, strength: number, more: (ctx: Ctx) => void): void {
    if (strength < 0.03) return;
    const { reach, w, h } = this;
    const b = this.box.ctx;
    const [left, top] = [x - reach * BEHIND, y - reach * ASIDE];
    b.globalCompositeOperation = "source-over";
    b.clearRect(0, 0, w, h);
    b.save();
    b.translate(-left, -top);
    // Only the part of the picture that exists: some browsers draw nothing when asked for more.
    const [x0, y0] = [Math.max(0, left), Math.max(0, top)];
    const [x1, y1] = [Math.min(back.lit.width / back.k, left + w), Math.min(back.lit.height / back.k, top + h)];
    if (x1 > x0 && y1 > y0) b.drawImage(back.lit, x0 * back.k, y0 * back.k, (x1 - x0) * back.k, (y1 - y0) * back.k, x0, y0, x1 - x0, y1 - y0);
    more(b);
    // The light hanging in the water itself.
    b.fillStyle = fade(this.pal.lamp!, 0.13);
    b.fillRect(left, top, w, h);
    b.globalCompositeOperation = "destination-in";
    b.translate(x, y);
    b.rotate(angle);
    b.drawImage(this.mask, -reach, -reach, reach * 2, reach * 2);
    b.restore();
    ctx.globalAlpha = clamp(strength);
    ctx.drawImage(this.box.canvas, left, top, w, h);
    ctx.globalAlpha = 1;
  }
}
