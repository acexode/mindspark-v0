import type { LiveView } from "@/lib/domain/arena-live/live-view";
import { CITIES } from "@/lib/domain/arena-live/worlds/sky-cities";
import { fade, teamColour } from "../../stage/paint";
import type { Ctx, Palette } from "../../stage/types";
import type { Berth } from "./craft";

/** In the lobby there are no standings yet, so each city wears its own name and its crew. */
export function drawNames(ctx: Ctx, homes: Berth[], view: LiveView, pal: Palette, type: number): void {
  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  ctx.lineWidth = 5;
  ctx.strokeStyle = fade(pal.space1!, 0.75);
  homes.forEach((h, team) => {
    const n = view.players.filter((p) => p.team === team && !p.away).length;
    const y = h.y + 150 * h.s;
    const say = (words: string, size: number, weight: number, colour: string, down: number) => {
      ctx.font = `${weight} ${size}px Lexend, sans-serif`;
      ctx.fillStyle = colour;
      ctx.strokeText(words, h.x, y + down);
      ctx.fillText(words, h.x, y + down);
    };
    say(CITIES[team]!, Math.max(15 * type, 21 * h.s), 600, teamColour(pal, team), 0);
    // On a phone the cities stand too close for a second line; the lists below say who is where.
    if (h.s > 0.3) say(n === 0 ? "Nobody yet" : n === 1 ? "1 on board" : `${n} on board`, Math.max(12 * type, 13 * h.s), 500, pal.paper!, 19 * type);
  });
}
