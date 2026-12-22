import { middle, type HexId } from "@/lib/domain/arena-live/worlds/hex";
import { fade, mix, noise2, teamColour } from "../../stage/paint";
import type { Ctx, Palette } from "../../stage/types";
import type { Camera, Spot } from "./camera";
import { hexagon } from "./outline";
import type { Relief } from "./relief";

/** What the player needs to see at once: where they are aiming, where else they could, and which patches the storm will take. */
export class Marks {
  constructor(private cam: Camera, private relief: Relief, private pal: Palette, private team: number) {}

  private spot(id: HexId, lift = 0): Spot {
    const m = middle(id);
    return this.cam.at(m.x, m.y, this.relief.height(m.x, m.y) + lift);
  }

  /** Places within reach: a light ring and a seed hole on each, brighter under the pointer. */
  open(ctx: Ctx, ids: readonly HexId[], hover: HexId | null): void {
    const { pal, cam } = this;
    const line = Math.max(1.4, cam.unit * 0.032);
    ctx.beginPath();
    for (const id of ids) hexagon(ctx, id, 0.84, cam, this.relief);
    ctx.fillStyle = fade(pal.moringa!, 0.2);
    ctx.fill();
    ctx.lineWidth = line * 2.2;
    ctx.strokeStyle = fade(pal.shade!, 0.28);
    ctx.stroke();
    ctx.lineWidth = line * 1.2;
    ctx.strokeStyle = fade(pal.moringa!, 0.95);
    ctx.setLineDash([line * 4, line * 3.2]);
    ctx.stroke();
    ctx.setLineDash([]);
    if (!hover || !ids.includes(hover)) return;
    ctx.beginPath();
    hexagon(ctx, hover, 0.86, cam, this.relief);
    ctx.fillStyle = fade(pal.moringa!, 0.45);
    ctx.fill();
    ctx.lineWidth = line * 2.6;
    ctx.strokeStyle = pal.moringa!;
    ctx.stroke();
  }

  /** Where the player is aiming: a bold ring in their colour, breathing. */
  target(ctx: Ctx, id: HexId, t: number): void {
    const { pal, cam } = this;
    const colour = teamColour(pal, this.team);
    const line = Math.max(2.4, cam.unit * 0.09);
    const breath = 0.9 + Math.sin(t * 3.4) * 0.035;
    ctx.beginPath();
    hexagon(ctx, id, breath, cam, this.relief, 0.03);
    ctx.fillStyle = fade(colour, 0.42);
    ctx.fill();
    ctx.lineJoin = "round";
    ctx.lineWidth = line * 2;
    ctx.strokeStyle = pal.ink!;
    ctx.stroke();
    ctx.lineWidth = line * 1.15;
    ctx.strokeStyle = colour;
    ctx.stroke();
  }

  /** The same rings again, over whatever trees stand in them. */
  over(ctx: Ctx, ids: readonly HexId[], aim: HexId | null): void {
    const { pal, cam } = this;
    const line = Math.max(1.4, cam.unit * 0.032);
    ctx.beginPath();
    for (const id of ids) hexagon(ctx, id, 0.84, cam, this.relief);
    ctx.lineWidth = line * 1.2;
    ctx.strokeStyle = fade(pal.moringa!, 0.7);
    ctx.setLineDash([line * 4, line * 3.2]);
    ctx.stroke();
    ctx.setLineDash([]);
    if (!aim) return;
    ctx.beginPath();
    hexagon(ctx, aim, 0.9, cam, this.relief);
    ctx.lineWidth = Math.max(3.4, cam.unit * 0.13);
    ctx.strokeStyle = fade(pal.ink!, 0.6);
    ctx.stroke();
    ctx.lineWidth = Math.max(2, cam.unit * 0.075);
    ctx.strokeStyle = teamColour(pal, this.team);
    ctx.stroke();
  }

  /** A pin over it with a seedling inside, so it can be found from across the room. */
  pin(ctx: Ctx, id: HexId, t: number): void {
    const { pal, cam } = this;
    const p = this.spot(id);
    const r = Math.max(11, cam.unit * 0.33);
    const y = p.y - r * 2.5 - Math.abs(Math.sin(t * 2.6)) * r * 0.35;
    ctx.beginPath();
    ctx.arc(p.x, y, r, Math.PI * 0.82, Math.PI * 0.18);
    ctx.quadraticCurveTo(p.x + r * 0.5, y + r * 1.05, p.x, y + r * 1.75);
    ctx.quadraticCurveTo(p.x - r * 0.5, y + r * 1.05, p.x - r * Math.cos(Math.PI * 0.18), y + r * Math.sin(Math.PI * 0.18));
    ctx.closePath();
    ctx.lineJoin = "round";
    ctx.lineWidth = r * 0.3;
    ctx.strokeStyle = pal.ink!;
    ctx.stroke();
    ctx.fillStyle = teamColour(pal, this.team);
    ctx.fill();
    ctx.strokeStyle = pal.ink!;
    ctx.lineWidth = r * 0.17;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(p.x, y + r * 0.55);
    ctx.lineTo(p.x, y - r * 0.05);
    ctx.stroke();
    ctx.fillStyle = pal.ink!;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(p.x, y + r * 0.02);
      ctx.quadraticCurveTo(p.x + side * r * 0.08, y - r * 0.6, p.x + side * r * 0.62, y - r * 0.52);
      ctx.quadraticCurveTo(p.x + side * r * 0.6, y + r * 0.02, p.x, y + r * 0.02);
      ctx.fill();
    }
  }

  /** Lonely patches while a storm is on its way: sand already whirling round them. */
  danger(ctx: Ctx, ids: readonly HexId[], t: number, mine: (id: HexId) => boolean): void {
    const { pal } = this;
    ctx.lineCap = "round";
    for (const id of ids) {
      const p = this.spot(id);
      const own = mine(id);
      for (let i = 0; i < 3; i++) {
        const a = t * (4 - i * 0.6) + i * 2.1 + noise2(p.x, 1) * 6;
        ctx.strokeStyle = own ? (i === 1 ? pal.moringa! : pal.flame!) : fade(pal.dust!, 0.9);
        ctx.lineWidth = p.s * (own ? 0.075 : 0.05);
        ctx.beginPath();
        ctx.ellipse(p.x, p.y - p.s * (0.08 + i * 0.24), p.s * (0.42 + i * 0.16), p.s * (0.2 + i * 0.07), 0, a, a + 3.6);
        ctx.stroke();
      }
    }
  }

  /** "3" on a water hole nobody holds: it is worth going out of your way for. */
  worth(ctx: Ctx, id: HexId, words: string): void {
    const { pal } = this;
    const p = this.spot(id);
    const r = Math.max(8.5, p.s * 0.24);
    ctx.fillStyle = pal.moringa!;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - r * 1.5);
    ctx.bezierCurveTo(p.x + r * 0.5, p.y - r * 0.7, p.x + r, p.y - r * 0.3, p.x + r, p.y + r * 0.25);
    ctx.arc(p.x, p.y + r * 0.25, r, 0, Math.PI);
    ctx.bezierCurveTo(p.x - r, p.y - r * 0.3, p.x - r * 0.5, p.y - r * 0.7, p.x, p.y - r * 1.5);
    ctx.fill();
    ctx.fillStyle = mix(pal.deep!, pal.ink!, 0.4);
    ctx.font = `700 ${r * 1.35}px Lexend, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText(words, p.x, p.y + r * 0.7);
  }

  /** A village's name on a board in its own colour. */
  name(ctx: Ctx, id: HexId, team: number, words: string, type: number): void {
    const { pal } = this;
    const m = middle(id);
    const p = this.cam.at(m.x, m.y + 0.95, this.relief.height(m.x, m.y));
    const size = Math.max(10.5 * type, p.s * 0.25);
    ctx.font = `600 ${size}px Lexend, sans-serif`;
    ctx.textAlign = "center";
    const wide = ctx.measureText(words).width + size * 1.3;
    ctx.fillStyle = teamColour(pal, team);
    ctx.beginPath();
    ctx.roundRect(p.x - wide / 2, p.y - size * 0.8, wide, size * 1.6, size * 0.45);
    ctx.fill();
    ctx.fillStyle = pal.ink!;
    ctx.fillText(words, p.x, p.y + size * 0.36);
  }
}
