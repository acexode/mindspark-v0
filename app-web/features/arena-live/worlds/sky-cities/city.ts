import { clamp, fade, glow, makeCanvas, mix, teamColour } from "../../stage/paint";
import type { Ctx, Palette } from "../../stage/types";
import { eko } from "./city-eko";
import { nok } from "./city-nok";
import { oyo } from "./city-oyo";
import { zazzau } from "./city-zazzau";
import { BOX, Kit, type CityPlan, type Wash, type Win } from "./kit";

export const PLANS: readonly CityPlan[] = [eko, nok, zazzau, oyo];
/** How finely the lights are followed. */
const STEPS = 160;
const BLOOM = 7;

/** From shine to how many windows are lit, 0 to 1. */
export function lightOf(shine: number): number {
  return shine <= 0 ? 0 : clamp(0.07 + 0.93 * (shine / 210) ** 0.9);
}

/** One city as pictures: its body, the same body out of the light, its lit windows, and their glow. */
export class City {
  private body: HTMLCanvasElement;
  private shade: HTMLCanvasElement;
  private lights: { canvas: HTMLCanvasElement; ctx: Ctx };
  private bloom: { canvas: HTMLCanvasElement; ctx: Ctx };
  private wins: Win[];
  private washes: Wash[];
  private level = -1;
  readonly mast: [number, number];

  constructor(readonly team: number, readonly s: number, private flip: boolean, scale: number, private pal: Palette) {
    const plan = PLANS[team % 4]!;
    this.mast = [plan.mast[0] * (flip ? -1 : 1), plan.mast[1]];
    const px = s * scale;
    const body = makeCanvas(BOX.w, BOX.h, px);
    body.ctx.translate(-BOX.left, -BOX.top);
    const kit = new Kit(body.ctx, pal, String(team));
    plan.paint(kit);
    this.body = body.canvas;
    // By rank, so the share of windows lit is exactly the city's light, even when it has very little.
    const ranked = kit.wins.sort((a, b) => a.k - b.k);
    this.wins = ranked.map((w, i) => ({ ...w, k: (i + 0.5) / ranked.length }));
    this.washes = kit.washes;
    const shade = makeCanvas(BOX.w, BOX.h, px);
    shade.ctx.drawImage(body.canvas, 0, 0, BOX.w, BOX.h);
    shade.ctx.globalCompositeOperation = "source-atop";
    shade.ctx.fillStyle = fade(mix(pal.space1!, pal.space2!, 0.45), 0.86);
    shade.ctx.fillRect(0, 0, BOX.w, BOX.h);
    this.shade = shade.canvas;
    this.lights = makeCanvas(BOX.w, BOX.h, px);
    this.bloom = makeCanvas(BOX.w / BLOOM, BOX.h / BLOOM, Math.max(1, px));
  }

  /** Repaints the lights only when some have changed. */
  private light(level: number): void {
    const now = Math.round(level * STEPS);
    if (now === this.level) return;
    this.level = now;
    const { ctx, canvas } = this.lights;
    ctx.clearRect(0, 0, BOX.w, BOX.h);
    ctx.save();
    ctx.translate(-BOX.left, -BOX.top);
    const tones = [this.pal.window!, mix(teamColour(this.pal, this.team), this.pal.paper!, 0.18), this.pal.spark!];
    for (const w of this.washes) {
      const on = clamp((level - w.k * 0.8) * 6);
      if (on <= 0) continue;
      ctx.save();
      ctx.translate(w.x, w.y);
      ctx.scale(1, w.ry / w.rx);
      glow(ctx, 0, 0, w.rx, w.tone === 0 ? this.pal.sun2! : tones[w.tone]!, 0.5 * on);
      glow(ctx, 0, 0, w.rx * 0.6, tones[w.tone]!, 0.4 * on);
      ctx.restore();
    }
    tones.forEach((colour, tone) => {
      ctx.fillStyle = colour;
      ctx.beginPath();
      for (const w of this.wins) {
        if (w.k * STEPS > now || now === 0) break;
        if (w.tone !== tone) continue;
        if (w.arch) ctx.roundRect(w.x, w.y, w.w, w.h, [w.w / 2, w.w / 2, 0, 0]);
        else ctx.rect(w.x, w.y, w.w, w.h);
      }
      ctx.fill();
    });
    ctx.restore();
    const b = this.bloom;
    b.ctx.clearRect(0, 0, BOX.w, BOX.h);
    b.ctx.drawImage(canvas, 0, 0, BOX.w / BLOOM, BOX.h / BLOOM);
  }

  /** `level` is its light, `sun` how much daylight falls on it, `flash` a moment of white when it is hit. */
  draw(ctx: Ctx, x: number, y: number, level: number, sun: number, flash: number): void {
    this.light(level);
    const colour = teamColour(this.pal, this.team);
    const { s } = this;
    if (level > 0) glow(ctx, x, y - 40 * s, (170 + level * 60) * s, colour, 0.1 + level * 0.2);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(this.flip ? -s : s, s);
    const put = (c: HTMLCanvasElement, alpha: number) => {
      if (alpha <= 0.01) return;
      ctx.globalAlpha = Math.min(1, alpha);
      ctx.drawImage(c, BOX.left, BOX.top, BOX.w, BOX.h);
    };
    put(this.body, 1);
    // With its own lights out a city is only an outline against the sky.
    put(this.shade, 1 - clamp(0.06 + sun * (0.12 + 0.44 * clamp(level * 4)) + level * 0.42));
    put(this.lights.canvas, 1);
    ctx.globalCompositeOperation = "lighter";
    put(this.bloom.canvas, 0.34 + level * 0.3);
    if (flash > 0) put(this.bloom.canvas, flash);
    ctx.restore();
  }
}
