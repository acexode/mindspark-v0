/**
 * Arena live: rooms of up to 40 students on their own devices, in two to four teams, playing one of four worlds at the
 * same time. A room is one value, changed only on the server by `act` (a player did something) and `advance` (time
 * passed). Everything here is pure; times are epoch milliseconds from the server's clock.
 */

export const WORLD_IDS = ["regatta", "bronzes", "green-wall", "sky-cities"] as const;
export type WorldId = (typeof WORLD_IDS)[number];

export const MAX_PLAYERS = 40;
export const MIN_TEAMS = 2;
export const MAX_TEAMS = 4;
export const COUNTDOWN_MS = 6_000;
/** A player not heard from for this long is away: nobody waits for them and their team is not measured by them. */
export const AWAY_MS = 40_000;
/** A room ends this long after the last person leaves, and is deleted a day after it was made. */
export const EMPTY_MS = 120_000;
export const ROOM_LIFE_MS = 24 * 3_600_000;
export const FEED_KEPT = 40;

/** One question as the room keeps it. The key stays on the server: rooms are never sent whole. */
export interface RoomCard {
  id: string;
  difficulty: 1 | 2 | 3;
  /** Option ids in the order everyone sees them. */
  order: string[];
  key: string;
  graceMs: number;
  limitMs: number;
}

export interface GivenAnswer {
  /** Index into `room.cards`. */
  card: number;
  optionId: string;
  ok: boolean;
}

/** Sprint worlds: where one player is in their own run of questions. */
export interface SprintRun {
  /** The card in front of them, or null between questions. */
  card: number | null;
  /** Counts up with every card, so a late tap cannot answer the next one. */
  n: number;
  shownAt: number;
  /** When the next card may be drawn. */
  opensAt: number;
  seen: number[];
  /** Computers only: when their answer lands. */
  dueAt?: number;
}

export interface LivePlayer {
  /** Short public id, the only one the browser sees. */
  id: string;
  /** Missing for computers, and for someone whose account was deleted. */
  profileId?: string;
  /** A call sign from our list: nobody types a name, so nobody can type anything else. */
  name: string;
  team: number;
  /** Computers only: how often it is right, 0 to 1. */
  bot?: number;
  joinedAt: number;
  seenAt: number;
  left?: boolean;
  right: number;
  wrong: number;
  streak: number;
  bestStreak: number;
  /** What they have chosen to do next. Its meaning is the world's. */
  choice?: string;
  run?: SprintRun;
  /** Rounds worlds: this round's answer. `at` may be in the future for a computer. */
  answer?: { optionId: string; ok: boolean; at: number };
  /** Rounds worlds: happy to move on from the answer. */
  ready?: boolean;
  given: GivenAnswer[];
  /** Whatever the world counts for a player (metres, trees, treasures, power). */
  stat: number;
  /** The result has been added to their profile. */
  collected?: boolean;
  cheeredAt?: number;
}

/** Something that happened, for the scene to act out and (when it has `words`) for the feed. */
export interface LiveEvent {
  n: number;
  at: number;
  kind: string;
  team?: number;
  player?: string;
  /** Another team this was done to. */
  target?: number;
  value?: number;
  /** A place or thing in the world: a tile, a treasure. */
  spot?: string;
  words?: string;
}

export interface RoundState {
  index: number;
  total: number;
  phase: "question" | "reveal";
  from: number;
  until: number;
}

export interface LiveRoom<G = unknown> {
  code: string;
  world: WorldId;
  status: "lobby" | "running" | "over";
  hostId: string;
  level: string;
  classLevel: string;
  subjectId: string;
  /** Missing: the whole subject, mixed. */
  topicId?: string;
  teamCount: number;
  players: LivePlayer[];
  /** Changes with every game, so a second game in the room is a new one. */
  seed: string;
  version: number;
  createdAt: number;
  startsAt?: number;
  endsAt?: number;
  /** The countdown is over and the world is set up. */
  begun?: boolean;
  overAt?: number;
  cards: RoomCard[];
  round?: RoundState;
  tickAt?: number;
  game: G;
  feed: LiveEvent[];
  eventCount: number;
  games: number;
  /** When the host's big screen was last heard from; missing when there is none. */
  screenAt?: number;
}

export interface TeamScore {
  score: number;
  /** The score in the world's own words: "640 m", "12 treasures". */
  label: string;
}

/**
 * One world's rules. Functions change the room they are given (the engine hands them a copy) and must be
 * deterministic: any chance comes from `rng`, seeded from the room.
 *
 * "sprint": everyone answers their own questions as fast as they like until time runs out.
 * "rounds": everyone gets the same question at the same moment; the round is settled when all are in.
 */
export interface WorldRules<G = unknown> {
  id: WorldId;
  pace: "sprint" | "rounds";
  /** Sprint: how long a game lasts. */
  lastsMs?: number;
  /** Rounds: how many questions. */
  rounds?: number;
  /** Rounds: how long the answer stays up when someone is still choosing. */
  revealMs?: number;
  setup(room: LiveRoom<G>): G;
  /** Checks a choice made by a player; null refuses it. */
  choose?(room: LiveRoom<G>, player: LivePlayer, raw: string): string | null;
  /** Choices are plans for the next round, so rivals never see them; the world's own state says what was done. */
  secretChoices?: boolean;
  /** A computer's choice before its next question. */
  botChoose?(room: LiveRoom<G>, player: LivePlayer, rng: () => number): string | undefined;
  /** Sprint: which difficulty the player's next question should be. */
  tier?(room: LiveRoom<G>, player: LivePlayer): "steady" | "hard" | "any";
  /** Sprint: someone answered. */
  answered?(room: LiveRoom<G>, player: LivePlayer, card: RoomCard, ok: boolean, at: number): void;
  /** Rounds: the question closed; `player.answer` holds what each did (missing: nothing). */
  settled?(room: LiveRoom<G>, card: RoomCard, at: number): void;
  /** Rounds: the answer has been up long enough and the next question is about to open. Votes are counted here. */
  opening?(room: LiveRoom<G>, at: number): void;
  tickEveryMs?: number;
  tick?(room: LiveRoom<G>, at: number): void;
  scores(room: LiveRoom<G>): TeamScore[];
  /** True ends the game early (someone reached the sea). */
  done?(room: LiveRoom<G>): boolean;
  /**
   * What a player may see of the world's state. Left out: all of it. With no player it is a screen for everyone: no
   * plans, and nothing that says who was right.
   */
  view?(room: LiveRoom<G>, me: LivePlayer | null): unknown;
}
