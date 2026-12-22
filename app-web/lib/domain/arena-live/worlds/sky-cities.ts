import { teamsOf } from "../room";
import type { WorldRules } from "../types";

/** Placeholder rules: one point per right answer. */
interface Game {
  points: number[];
}

export const skyCities: WorldRules<Game> = {
  id: "sky-cities",
  pace: "rounds",
  rounds: 8,
  setup: (room) => ({ points: teamsOf(room).map(() => 0) }),
  scores: (room) => room.game.points.map((n) => ({ score: n, label: String(n) })),
};
