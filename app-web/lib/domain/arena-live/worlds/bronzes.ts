import { seededRng } from "@/lib/domain/utme/random";
import { crew, emit, teamsOf } from "../room";
import type { LivePlayer, LiveRoom, WorldRules } from "../types";

/**
 * Bring Them Home. A palace's bronzes lie on the sea floor with something that has grown fond of them. Crews dive
 * together and push their luck together.
 *
 * - Half a crew right (or more) lifts one piece into the net, worth the depth they are at; one more when all are right
 *   (in a big crew, all but one in five).
 * - Fewer than half, and the guardian wakes and takes the net. What is already home is home for good.
 * - While the answer is up the crew votes: deeper, stay, or send the net up, which costs them two steps of depth.
 * - The last round has no vote. A right answer brings the whole net home; a wrong one loses it.
 */
export const DEPTHS = 5;
export const DIVES = 8;
/** Sending the net up means going part of the way with it. */
export const RISE = 2;
/** One miss is forgiven for every this many divers, or a big crew would never be whole. */
const SLACK = 5;
export const VOTES = ["up", "stay", "deeper"] as const;
export type Vote = (typeof VOTES)[number];
/** Named so that a crew's name goes with its colour. */
export const CREWS: [string, string, string, string] = ["Lantern", "Marlin", "Coral", "Turtle"];

/** Kinds of court bronze, by the depth they lie at. Ordinary kinds of object, never one real piece. */
export const PIECES = {
  bracelet: { depth: 1, name: "a bracelet" },
  bell: { depth: 1, name: "a bell" },
  pendant: { depth: 1, name: "a pendant" },
  cockerel: { depth: 2, name: "a cockerel" },
  fish: { depth: 2, name: "a mudfish plaque" },
  stool: { depth: 2, name: "a stool" },
  plaque: { depth: 3, name: "a warrior plaque" },
  python: { depth: 3, name: "a python’s head" },
  hornblower: { depth: 3, name: "a horn blower" },
  leopard: { depth: 4, name: "a leopard" },
  rider: { depth: 4, name: "a horse rider" },
  tree: { depth: 4, name: "a tree of birds" },
  queen: { depth: 5, name: "a queen mother’s head" },
  king: { depth: 5, name: "a king’s head" },
  tusk: { depth: 5, name: "a crowned head with a carved tusk" },
} as const;
export type PieceId = keyof typeof PIECES;

export interface Bronze {
  id: PieceId;
  worth: number;
  /** Who was right when it was lifted. */
  by: string[];
}

export interface Dive {
  depth: number;
  net: Bronze[];
  home: Bronze[];
  /** What lies waiting at each depth, shallowest first. */
  finds: PieceId[];
  /** How this crew's last round went, for the screens. */
  last?: { ok: boolean; right: number; of: number; whole: boolean; lost: number };
  /** What the crew decided last, and with how many votes. */
  chose?: { vote: Vote; votes: number };
}

export interface BronzesGame {
  dives: Dive[];
  /** What the guardian is keeping. */
  hoard: PieceId[];
  /** Votes while the answer is up, by player. A browser only sees its own crew's. */
  votes: Record<string, Vote>;
}

export const worthOf = (pieces: readonly Bronze[]): number => pieces.reduce((n, b) => n + b.worth, 0);

export const isLastDive = (round?: { index: number; total: number }): boolean => round !== undefined && round.index + 1 >= round.total;

/** What a crew may do from here. Staying is always possible. */
export function canVote(dive: Dive, vote: Vote): boolean {
  if (vote === "deeper") return dive.depth < DEPTHS;
  return vote === "stay" || dive.net.length > 0;
}

/** Most votes wins, and a tie goes to the safer. Nobody voting means staying. */
export function countVotes(votes: readonly Vote[]): { vote: Vote; votes: number } {
  const counted = VOTES.map((vote) => ({ vote, votes: votes.filter((v) => v === vote).length }));
  const best = counted.reduce((a, b) => (b.votes > a.votes ? b : a));
  return best.votes === 0 ? { vote: "stay", votes: 0 } : best;
}

/** The next piece to lie at a depth: one this crew has not had, while there is one. */
function find(room: LiveRoom, team: number, depth: number, had: readonly PieceId[]): PieceId {
  const kinds = (Object.keys(PIECES) as PieceId[]).filter((id) => PIECES[id].depth === depth);
  const fresh = kinds.filter((id) => !had.includes(id));
  const from = fresh.length ? fresh : kinds.filter((id) => id !== had.at(-1));
  return from[Math.floor(seededRng(`${room.seed}:find:${team}:${depth}:${had.length}`)() * from.length)]!;
}

function bringHome(room: LiveRoom<BronzesGame>, team: number, at: number, words: string): void {
  const dive = room.game.dives[team]!;
  for (const b of dive.net) {
    for (const id of b.by) {
      const player = room.players.find((p) => p.id === id);
      if (player) player.stat += b.worth / b.by.length;
    }
  }
  emit(room, { at, kind: "home", team, value: worthOf(dive.net), spot: dive.net.map((b) => b.id).join(" "), words });
  dive.home = [...dive.home, ...dive.net];
  dive.net = [];
}

/** How a computer votes: keener on going up as the net fills, each with a nerve of its own. */
export function botVote(dive: Dive, nerve: number, divesLeft: number): Vote {
  const enough = dive.depth >= DEPTHS ? 6 : 8;
  if (dive.net.length > 0 && worthOf(dive.net) >= enough + (nerve - 0.5) * 7 - (divesLeft === 1 ? 4 : 0)) return "up";
  if (dive.depth >= DEPTHS) return "stay";
  return nerve < 0.12 && dive.depth > 2 ? "stay" : "deeper";
}

function settleCrew(room: LiveRoom<BronzesGame>, team: number, at: number, last: boolean): void {
  const dive = room.game.dives[team]!;
  const name = CREWS[team]!;
  const divers = crew(room, team, at);
  const right = divers.filter((p) => p.answer?.ok);
  const ok = divers.length > 0 && right.length * 2 >= divers.length;
  const missed = divers.length - right.length;
  const whole = ok && missed <= Math.floor(divers.length / SLACK);
  dive.last = { ok, right: right.length, of: divers.length, whole, lost: ok ? 0 : worthOf(dive.net) };
  dive.chose = undefined;
  if (!ok) {
    const lost = dive.net;
    dive.net = [];
    room.game.hoard = [...room.game.hoard, ...lost.map((b) => b.id)];
    const words = lost.length ? `She wakes, and takes ${worthOf(lost)} from ${name}’s net` : `She stirs, but ${name}’s net was empty`;
    return emit(room, { at, kind: lost.length ? "taken" : "stirs", team, value: worthOf(lost), spot: lost.map((b) => b.id).join(" ") || undefined, words });
  }
  const id = dive.finds[dive.depth - 1]!;
  const piece: Bronze = { id, worth: dive.depth + (whole ? 1 : 0), by: right.map((p) => p.id) };
  dive.net = [...dive.net, piece];
  const words = `${name} lift ${PIECES[id].name}, worth ${piece.worth}${!whole || divers.length === 1 ? "" : missed ? ". Nearly everyone was right" : ". Everyone was right"}`;
  emit(room, { at, kind: "lift", team, value: piece.worth, spot: id, words: last ? undefined : words });
  if (last) return bringHome(room, team, at, `${name} bring the last net home, worth ${worthOf(dive.net)}`);
  const had = [...dive.home, ...dive.net].map((b) => b.id).filter((b) => PIECES[b].depth === dive.depth);
  dive.finds = dive.finds.map((was, i) => (i === dive.depth - 1 ? find(room, team, dive.depth, had) : was));
}

function decide(room: LiveRoom<BronzesGame>, team: number, at: number): void {
  const dive = room.game.dives[team]!;
  const votes = room.players.filter((p) => p.team === team && !p.left).flatMap((p) => room.game.votes[p.id] ?? []);
  const chose = countVotes(votes.filter((v) => canVote(dive, v)));
  dive.chose = chose;
  if (chose.vote === "up") {
    bringHome(room, team, at, `${CREWS[team]} send ${worthOf(dive.net)} home`);
    dive.depth = Math.max(1, dive.depth - RISE);
  } else if (chose.vote === "deeper") {
    dive.depth += 1;
    emit(room, { at, kind: "deeper", team, value: dive.depth, words: `${CREWS[team]} go deeper, to ${dive.depth}` });
  } else emit(room, { at, kind: "stay", team, value: dive.depth });
}

const voter = (room: LiveRoom, p: LivePlayer) => seededRng(`${room.seed}:${p.id}:vote:${room.round?.index}`);

export const bronzes: WorldRules<BronzesGame> = {
  id: "bronzes",
  pace: "rounds",
  rounds: DIVES,
  revealMs: 14_000,
  setup: (room) => ({
    dives: teamsOf(room).map((team) => ({ depth: 1, net: [], home: [], finds: Array.from({ length: DEPTHS }, (_, i) => find(room, team, i + 1, [])) })),
    hoard: [],
    votes: {},
  }),

  /** The vote itself is kept apart, so a rival's browser learns only that someone has voted. */
  choose(room, player, raw) {
    const vote = VOTES.find((v) => v === raw);
    if (!vote || room.round?.phase !== "reveal" || isLastDive(room.round) || !canVote(room.game.dives[player.team]!, vote)) return null;
    room.game.votes = { ...room.game.votes, [player.id]: vote };
    return "voted";
  },

  settled(room, _card, at) {
    const last = isLastDive(room.round);
    const { game } = room;
    game.votes = {};
    for (const p of room.players) p.choice = undefined;
    // Lifts first, so that the guardian has the last word.
    const teams = teamsOf(room);
    const share = (t: number) => {
      const all = crew(room, t, at);
      return all.filter((p) => p.answer?.ok).length * 2 >= all.length ? 0 : 1;
    };
    for (const team of [...teams].sort((a, b) => share(a) - share(b))) settleCrew(room, team, at, last);
    if (last) return;
    for (const p of room.players) {
      if (p.bot !== undefined && !p.left) game.votes[p.id] = botVote(game.dives[p.team]!, voter(room, p)(), room.round!.total - room.round!.index - 1);
    }
  },

  opening(room, at) {
    for (const team of teamsOf(room)) decide(room, team, at);
    room.game.votes = {};
    for (const p of room.players) p.choice = undefined;
    if (room.round && room.round.index + 2 >= room.round.total) emit(room, { at, kind: "last", words: "Last dive. The net comes home only if you are right" });
  },

  scores: (room) =>
    room.game.dives.map((d) => {
      const home = worthOf(d.home);
      return { score: home, label: `${home} home` };
    }),

  view(room, me) {
    // On a screen for everyone nothing says who was right, so nobody can work out who was not.
    const nameless = (list: Bronze[]) => list.map((b) => ({ ...b, by: [] }));
    if (!me) return { ...room.game, votes: {}, dives: room.game.dives.map((d) => ({ ...d, net: nameless(d.net), home: nameless(d.home) })) };
    const crewmates = new Set(room.players.filter((p) => p.team === me.team).map((p) => p.id));
    return { ...room.game, votes: Object.fromEntries(Object.entries(room.game.votes).filter(([id]) => crewmates.has(id))) };
  },
};
