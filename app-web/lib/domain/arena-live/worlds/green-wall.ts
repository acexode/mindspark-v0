import { teamsOf } from "../room";
import type { WorldRules } from "../types";

/** Placeholder rules: one point per right answer. */
interface Game {
  points: number[];
}

export const greenWall: WorldRules<Game> = {
  id: "green-wall",
  pace: "sprint",
  lastsMs: 240_000,
  setup: (room) => ({ points: teamsOf(room).map(() => 0) }),
  scores: (room) => room.game.points.map((n) => ({ score: n, label: String(n) })),
};
