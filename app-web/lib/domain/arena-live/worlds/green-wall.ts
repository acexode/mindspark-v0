import { seededRng } from "@/lib/domain/utme/random";
import { crew, emit, nameOf, teamsOf } from "../room";
import type { LivePlayer, LiveRoom, WorldRules } from "../types";
import { canAim, landOf, lonely, ranked, worthOf } from "./green-wall-aim";
import { apart, around, layLand, type HexId, type Plot } from "./hex";

/**
 * The Green Wall. The desert is walking, and the villages have agreed that whoever plants most of the land back keeps
 * the name of the forest. Everyone plants at once: a right answer turns the patch you are aiming at green.
 *
 * - You can aim at anything touching your own land. A rival's patch takes two: the first tramples it, the second is yours.
 * - Every 30 seconds a sandstorm takes the patches with fewer than two of their own beside them.
 * - A village itself is never lost, so there is always somewhere to plant from.
 */
export const DAY_MS = 4 * 60_000;
export const STORM_EVERY_MS = 30_000;
export const WARNING_MS = 10_000;
/** A small room still has a whole land to fill: with fewer planters than this in the biggest crew, rain helps. */
const PLANTERS = 5;
const MOST_RAIN = 3.2;
/** How often a computer reaches out instead of joining up. */
const BOLD = 0.25;

export interface Patch extends Plot {
  /** The village whose trees stand here. */
  team?: number;
  /** Trampled: one more right answer from a rival and it is theirs. */
  hurt?: boolean;
}

export type Wind = "west" | "east";
export interface GreenWallGame {
  tiles: Patch[];
  /** Growth each village has saved towards a patch of its own accord. */
  rain: number[];
  leader: number;
  /** The next storm; missing after the last one. */
  storm?: { n: number; at: number; from: Wind; warned: boolean };
  /** What the last one did. */
  last?: { at: number; from: Wind; lost: Array<{ id: HexId; team: number }> };
}
type Room = LiveRoom<GreenWallGame>;

/** The land depends only on what the lobby can see too, so people arrive on the map they will play. */
export function landFor(room: Pick<LiveRoom, "code" | "games" | "teamCount">): Patch[] {
  return layLand(room.teamCount, `${room.code}:${room.games}`).map((p) => (p.home === undefined ? p : { ...p, team: p.home }));
}

export function held(tiles: readonly Patch[], team: number): number {
  return tiles.reduce((n, t) => n + (t.team === team ? worthOf(t) : 0), 0);
}

/**
 * How many patches one right answer is worth. One in the biggest crew; more in a smaller crew, so that two people who
 * are right as often as ten hold as much land; and more all round when the room is small.
 */
export function rainFor(room: Room, team: number, at: number): number {
  const sizes = teamsOf(room).map((t) => crew(room, t, at).length);
  const biggest = Math.max(1, ...sizes);
  return (biggest / Math.max(1, sizes[team]!)) * Math.min(MOST_RAIN, Math.max(1, PLANTERS / biggest));
}

const pick = <T,>(best: readonly T[], from: number, rng: () => number): T | undefined => best[Math.floor(rng() * Math.min(from, best.length))];
const others = (room: Room, player: LivePlayer): HexId[] => room.players.flatMap((p) => (p !== player && p.team === player.team && !p.left && p.choice ? [p.choice] : []));

/** Everyone is always aiming at something they could plant. */
function reaim(room: Room): void {
  const land = landOf(room.game.tiles);
  for (const p of room.players) {
    if (p.left || (p.choice && canAim(land, p.choice, p.team))) continue;
    p.choice = ranked(land, p.team, others(room, p))[0]?.id;
  }
}

type Deed = "plant" | "mend" | "trample" | "take";
/** One right answer's work on one patch. */
function work(tile: Patch, team: number): Deed {
  if (tile.team === undefined) {
    tile.team = team;
    return "plant";
  }
  if (tile.team === team) {
    tile.hurt = undefined;
    return "mend";
  }
  if (!tile.hurt) {
    tile.hurt = true;
    return "trample";
  }
  tile.team = team;
  tile.hurt = undefined;
  return "take";
}

function wordsFor(deed: Deed, tile: Patch, name: string): string | undefined {
  if (tile.ground === "water" && deed !== "trample") return deed === "mend" ? `${name} saves the water hole` : `${name} reaches a water hole. It counts as three`;
  if (deed === "take") return `${name} takes over a trampled patch`;
  if (deed === "trample") return tile.ground === "water" ? `${name} is going for a water hole` : undefined;
  return deed === "mend" ? `${name} mends a trampled patch` : undefined;
}

function plant(room: Room, player: LivePlayer, tile: Patch, at: number, rained: boolean): void {
  const target = tile.team;
  const deed = work(tile, player.team);
  if (deed === "plant" || deed === "take") player.stat += 1;
  emit(room, { at, kind: deed, team: player.team, player: player.id, target: target === player.team ? undefined : target, value: rained ? 2 : 1, spot: tile.id, words: wordsFor(deed, tile, player.name) });
}

function lead(room: Room, player: LivePlayer, at: number): void {
  const { game } = room;
  const now = teamsOf(room).map((t) => held(game.tiles, t));
  const best = now.reduce((a, n, t) => (n > now[a]! ? t : a), 0);
  if (best === game.leader || best !== player.team || now.filter((n) => n === now[best]).length > 1 || now[best]! < 5) return;
  if (game.leader !== -1) emit(room, { at, kind: "lead", team: best, player: player.id, words: `${nameOf(room, player.id)} puts the village in front` });
  game.leader = best;
}

function strike(room: Room, at: number): void {
  const { game } = room;
  const { n, from } = game.storm!;
  const land = landOf(game.tiles);
  const gone = game.tiles.filter((t) => lonely(land, t));
  game.last = { at, from, lost: gone.map((t) => ({ id: t.id, team: t.team! })) };
  for (const t of gone) {
    t.team = undefined;
    t.hurt = undefined;
  }
  const many = gone.length;
  emit(room, { at, kind: "storm", spot: from, value: many, words: many === 0 ? "The storm found nothing standing alone" : many === 1 ? "The storm took one lonely patch" : `The storm took ${many} lonely patches` });
  game.storm = nextStorm(room, n + 1);
}

function nextStorm(room: Room, n: number): GreenWallGame["storm"] {
  const at = room.startsAt! + n * STORM_EVERY_MS;
  if (at >= room.endsAt!) return undefined;
  return { n, at, from: seededRng(`${room.seed}:storm:${n}`)() < 0.5 ? "west" : "east", warned: false };
}

export const greenWall: WorldRules<GreenWallGame> = {
  id: "green-wall",
  pace: "sprint",
  lastsMs: DAY_MS,
  setup(room) {
    room.game = { tiles: landFor(room), rain: teamsOf(room).map(() => 0), leader: -1 };
    room.game.storm = nextStorm(room, 1);
    for (const p of room.players) p.choice = undefined;
    reaim(room);
    return room.game;
  },
  choose: (room, player, raw) => (canAim(landOf(room.game.tiles), raw, player.team) ? raw : null),
  /** A strong computer plays one of the best patches; any of them may get bold and reach for the middle of the land. */
  botChoose(room, player, rng) {
    const best = ranked(landOf(room.game.tiles), player.team, others(room, player));
    if (rng() < BOLD) return [...best].sort((a, b) => apart(a.id, "0,0") - apart(b.id, "0,0"))[0]?.id;
    return pick(best, (player.bot ?? 0.5) > 0.7 ? 2 : 5, rng)?.id;
  },
  answered(room, player, _card, ok, at) {
    if (!ok) return emit(room, { at, kind: "miss", team: player.team, player: player.id });
    const { game } = room;
    const land = landOf(game.tiles);
    const aim = player.choice && canAim(land, player.choice, player.team) ? player.choice : ranked(land, player.team, others(room, player))[0]?.id;
    if (!aim) return;
    plant(room, player, land.get(aim)! as Patch, at, false);
    game.rain[player.team]! += rainFor(room, player.team, at) - 1;
    while (game.rain[player.team]! >= 0.999) {
      game.rain[player.team]! -= 1;
      // Rain falls on open sand beside what was just planted, wherever it likes; failing that, somewhere sensible.
      const chance = seededRng(`${room.seed}:rain:${room.eventCount}`);
      const beside = around(aim).filter((id) => land.get(id)?.team === undefined && canAim(land, id, player.team));
      const next = beside.length > 0 ? land.get(beside[Math.floor(chance() * beside.length)]!) : pick(ranked(land, player.team), 4, chance);
      if (!next) break;
      plant(room, player, next as Patch, at, true);
    }
    reaim(room);
    lead(room, player, at);
  },
  tickEveryMs: WARNING_MS,
  tick(room, at) {
    const { storm } = room.game;
    if (storm && at >= storm.at) {
      strike(room, at);
      reaim(room);
    } else if (storm && !storm.warned && at >= storm.at - WARNING_MS) {
      storm.warned = true;
      emit(room, { at, kind: "wind", spot: storm.from, words: `Sandstorm from the ${storm.from}. Join up lonely patches` });
    }
  },
  scores: (room) =>
    teamsOf(room).map((team) => {
      const score = held(room.game.tiles, team);
      return { score, label: score === 1 ? "1 patch" : `${score} patches` };
    }),
};
