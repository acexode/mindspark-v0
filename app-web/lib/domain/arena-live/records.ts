import type { ArenaState, WorldRecord } from "@/lib/domain/arena/types";
import type { WorldId } from "./types";

const NONE: WorldRecord = { games: 0, wins: 0, best: 0, total: 0, at: "" };

/** Adds one finished live game to a student's record of that world. Totals only ever grow. */
export function addWorldGame(arena: ArenaState, game: { world: WorldId; won: boolean; stat: number; at: string }): ArenaState {
  const was = arena.worlds[game.world] ?? NONE;
  const now: WorldRecord = { games: was.games + 1, wins: was.wins + (game.won ? 1 : 0), best: Math.max(was.best, game.stat), total: was.total + game.stat, at: game.at };
  return { ...arena, worlds: { ...arena.worlds, [game.world]: now } };
}
