import { crew, emit, nameOf, teamsOf } from "../room";
import type { WorldRules } from "../types";

/**
 * The River Chooses. Once in a hundred years the great river picks the town it will run past, and it picks the crew
 * that reaches the sea first, before the sun is down. Everyone paddles at once: a right answer is a stroke.
 *
 * - A power stroke asks a hard question and carries twice as far.
 * - Two crewmates right within a few seconds of each other are in time with the drum: half as much again.
 * - A crew well behind the leader finds the fast water and gains a little on every stroke.
 */
export const RIVER_M = 1_000;
export const SUNSET_MS = 4 * 60_000;
/** What an even crew's right answers move the canoe, before anything extra, shared across the crew. */
const STROKE_M = 62;
/** How close two strokes must land to be in time. A bigger crew has less slack, or it would be on the drum all day. */
export function inTimeMs(crewSize: number): number {
  return Math.max(1_200, 12_000 / Math.max(1, crewSize));
}
const DRUM = 1.5;
const POWER = 2;
/** Paddling alone, a run of three right keeps its own beat. */
const RUN = 3;
const FAST_WATER_M = 90;
const FAST_WATER = 1.25;
export const MARKS = [250, 500, 750] as const;

export interface Canoe {
  m: number;
  /** When someone in the crew last had one right, and who. */
  last?: { at: number; by: string };
  strokes: number;
  inTime: number;
  passed: number;
  /** When it reached the sea. */
  home?: number;
}

export interface RegattaGame {
  canoes: Canoe[];
  leader: number;
}

export const STROKES = ["steady", "power"] as const;

function lead(game: RegattaGame): number {
  return game.canoes.reduce((best, c, i) => (c.m > game.canoes[best]!.m ? i : best), 0);
}

export const regatta: WorldRules<RegattaGame> = {
  id: "regatta",
  pace: "sprint",
  lastsMs: SUNSET_MS,
  setup: (room) => ({ canoes: teamsOf(room).map(() => ({ m: 0, strokes: 0, inTime: 0, passed: 0 })), leader: -1 }),
  choose: (_room, _player, raw) => ((STROKES as readonly string[]).includes(raw) ? raw : null),
  botChoose: (_room, player, rng) => (rng() < ((player.bot ?? 0.5) > 0.7 ? 0.45 : 0.2) ? "power" : "steady"),
  tier: (_room, player) => (player.choice === "power" ? "hard" : "steady"),

  answered(room, player, card, ok, at) {
    const canoe = room.game.canoes[player.team]!;
    if (!ok) return emit(room, { at, kind: "miss", team: player.team, player: player.id });
    const size = Math.max(1, crew(room, player.team, at).length);
    const alone = size === 1;
    const drum = alone ? player.streak >= RUN : canoe.last !== undefined && canoe.last.by !== player.id && at - canoe.last.at <= inTimeMs(size);
    const power = card.difficulty === 3 && player.choice === "power";
    const front = Math.max(...room.game.canoes.map((c) => c.m));
    const behind = front - canoe.m > FAST_WATER_M;
    const gain = (STROKE_M / size) * (power ? POWER : 1) * (drum ? DRUM : 1) * (behind ? FAST_WATER : 1);
    const from = canoe.m;
    canoe.m = Math.min(RIVER_M, canoe.m + gain);
    canoe.strokes += 1;
    canoe.inTime += drum ? 1 : 0;
    canoe.last = { at, by: player.id };
    player.stat += canoe.m - from;
    const words = drum && power ? `${player.name}: a power stroke, right on the drum` : drum ? `${player.name} is in time with the drum` : power ? `${player.name}: power stroke` : undefined;
    emit(room, { at, kind: "stroke", team: player.team, player: player.id, value: Math.round(gain), spot: `${power ? "power" : ""}${drum ? " drum" : ""}`.trim() || undefined, words });

    const mark = MARKS.filter((m) => canoe.m >= m).length;
    if (mark > canoe.passed) {
      canoe.passed = mark;
      emit(room, { at, kind: "mark", team: player.team, value: MARKS[mark - 1] });
    }
    const now = lead(room.game);
    if (now !== room.game.leader && canoe.m > 60) {
      if (room.game.leader !== -1) emit(room, { at, kind: "lead", team: now, player: player.id, words: `${nameOf(room, player.id)} takes the lead` });
      room.game.leader = now;
    }
    if (canoe.m >= RIVER_M && canoe.home === undefined) {
      canoe.home = at;
      emit(room, { at, kind: "home", team: player.team, player: player.id });
    }
  },
  done: (room) => room.game.canoes.some((c) => c.home !== undefined),
  scores: (room) => room.game.canoes.map((c) => ({ score: Math.round(c.m), label: `${Math.round(c.m)} m` })),
};

