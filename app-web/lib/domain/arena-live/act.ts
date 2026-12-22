import { seededRng, shuffled } from "@/lib/domain/utme/random";
import { allIn, allReady, deal, finish, REVEAL_MIN_MS, sprintAnswer } from "./engine";
import { callSign, CHEERS } from "./names";
import { emit, isAway, teamsOf } from "./room";
import { COUNTDOWN_MS, MAX_PLAYERS, MAX_TEAMS, MIN_TEAMS, WORLD_IDS, type LivePlayer, type LiveRoom, type WorldId } from "./types";
import { rulesOf } from "./worlds";

/** Everything a player can do in a room. The server fills in who and when; the browser only says what. */
export type LiveAction =
  | { do: "team"; team: number; player?: string }
  | { do: "shuffle" }
  | { do: "teams"; count: number }
  | { do: "world"; world: WorldId }
  | { do: "add-bot"; team: number; level: BotLevel }
  | { do: "remove"; player: string }
  | { do: "rename" }
  | { do: "start" }
  | { do: "again" }
  | { do: "leave" }
  | { do: "choose"; value: string }
  | { do: "next" }
  | { do: "answer"; n: number; optionId: string }
  | { do: "ready" }
  | { do: "cheer"; index: number };

export const BOT_LEVELS = ["easy", "fair", "strong"] as const;
export type BotLevel = (typeof BOT_LEVELS)[number];
const BOT_SKILL: Record<BotLevel, number> = { easy: 0.48, fair: 0.64, strong: 0.8 };

export interface ActResult {
  room: LiveRoom;
  /** Why it was refused, in words for the student. The room is then unchanged. */
  error?: string;
  /** The answer that was just taken, so the caller can record it as practice. */
  answered?: { cardId: string; optionId: string; ok: boolean; first: boolean };
}

const no = (room: LiveRoom, error: string): ActResult => ({ room, error });

function lightestTeam(room: LiveRoom): number {
  const sizes = teamsOf(room).map((t) => room.players.filter((p) => p.team === t && !p.left).length);
  return sizes.indexOf(Math.min(...sizes));
}

function newPlayer(room: LiveRoom, id: string, now: number, team = lightestTeam(room)): LivePlayer {
  const name = callSign(`${room.code}:${id}`, new Set(room.players.map((p) => p.name)));
  return { id, name, team, joinedAt: now, seenAt: now, right: 0, wrong: 0, streak: 0, bestStreak: 0, given: [], stat: 0 };
}

/** Adds someone, or brings them back to the seat they had. Joining a game under way is allowed: they start from now. */
export function join(input: LiveRoom, profileId: string, id: string, now: number): ActResult & { playerId?: string } {
  const room = structuredClone(input);
  const mine = room.players.find((p) => p.profileId === profileId);
  if (mine) {
    mine.left = undefined;
    mine.seenAt = now;
    room.version += 1;
    if (room.status === "running" && room.begun && rulesOf(room.world).pace === "sprint" && !mine.run) deal(room, rulesOf(room.world), mine, now);
    return { room, playerId: mine.id };
  }
  if (room.status === "over") return no(input, "That game has finished. Ask the host to start another.");
  if (room.players.filter((p) => !p.left).length >= MAX_PLAYERS) {
    // A person matters more than a computer: one makes way.
    const spare = room.players.findIndex((p) => p.bot !== undefined);
    if (spare === -1) return no(input, `This room is full: ${MAX_PLAYERS} players is the most.`);
    room.players.splice(spare, 1);
  }
  const player = { ...newPlayer(room, id, now), profileId };
  room.players.push(player);
  room.version += 1;
  emit(room, { at: now, kind: "joined", team: player.team, player: id, words: `${player.name} is here` });
  if (room.status === "running" && room.begun && rulesOf(room.world).pace === "sprint") deal(room, rulesOf(room.world), player, now);
  return { room, playerId: id };
}

/** Marks someone as still here. Kept apart from actions so it does not wake every screen in the room. */
export function touch(input: LiveRoom, playerId: string, now: number): LiveRoom {
  const back = input.players.some((p) => p.id === playerId && isAway(p, now));
  return { ...input, version: back ? input.version + 1 : input.version, players: input.players.map((p) => (p.id === playerId ? { ...p, seenAt: now } : p)) };
}

function passHost(room: LiveRoom, now: number): void {
  const people = room.players.filter((p) => p.bot === undefined && !p.left);
  const next = people.find((p) => !isAway(p, now)) ?? people[0];
  if (next) room.hostId = next.id;
}

/** Whoever leads the room: the host, or anyone if the host has gone quiet. */
export function leads(room: LiveRoom, playerId: string, now: number): boolean {
  if (room.hostId === playerId) return true;
  const host = room.players.find((p) => p.id === room.hostId);
  return !host || Boolean(host.left) || isAway(host, now);
}

export function act(input: LiveRoom, playerId: string, action: LiveAction, now: number): ActResult {
  const room = structuredClone(input);
  const me = room.players.find((p) => p.id === playerId && !p.left);
  if (!me) return no(input, "You are not in this room.");
  me.seenAt = now;
  const rules = rulesOf(room.world);
  const host = leads(room, playerId, now);
  const lobby = room.status === "lobby";
  const live = room.status === "running" && Boolean(room.begun);
  let answered: ActResult["answered"];

  switch (action.do) {
    case "team": {
      const who = action.player && host ? room.players.find((p) => p.id === action.player && !p.left) : me;
      if (!lobby || !who || !teamsOf(room).includes(action.team)) return no(input, "Teams are fixed once the game starts.");
      who.team = action.team;
      break;
    }
    case "shuffle": {
      if (!lobby || !host) return no(input, "Only the host can shuffle the teams.");
      const order = shuffled(room.players, seededRng(`${room.code}:${room.version}`));
      // People are dealt out before computers, so no team is all computers while another is all people.
      [...order.filter((p) => p.bot === undefined), ...order.filter((p) => p.bot !== undefined)].forEach((p, i) => (p.team = i % room.teamCount));
      break;
    }
    case "teams": {
      if (!lobby || !host || !Number.isInteger(action.count) || action.count < MIN_TEAMS || action.count > MAX_TEAMS) return no(input, "Only the host can change the teams.");
      room.teamCount = action.count;
      for (const p of room.players) if (p.team >= action.count) p.team = lightestTeam(room);
      break;
    }
    case "world": {
      if (!lobby || !host || !WORLD_IDS.includes(action.world)) return no(input, "Only the host can change the world.");
      room.world = action.world;
      break;
    }
    case "add-bot": {
      if (!lobby || !host || !teamsOf(room).includes(action.team) || !BOT_LEVELS.includes(action.level)) return no(input, "Only the host can add computer players.");
      if (room.players.length >= MAX_PLAYERS) return no(input, "The room is full.");
      room.eventCount += 1;
      room.players.push({ ...newPlayer(room, `c${room.eventCount}`, now, action.team), bot: BOT_SKILL[action.level] });
      break;
    }
    case "remove": {
      const who = room.players.find((p) => p.id === action.player);
      if (!lobby || !host || !who || who.id === room.hostId) return no(input, "Only the host can remove someone, before the game starts.");
      room.players = room.players.filter((p) => p !== who);
      break;
    }
    case "rename": {
      if (!lobby) return no(input, "Names are fixed once the game starts.");
      me.name = callSign(`${room.code}:${me.id}:${room.version}`, new Set(room.players.map((p) => p.name)));
      break;
    }
    case "start": {
      if (!lobby || !host) return no(input, "Only the host can start the game.");
      const empty = teamsOf(room).filter((t) => !room.players.some((p) => p.team === t && !p.left));
      if (empty.length > 0) return no(input, "Every team needs at least one player. Move someone, or add a computer player.");
      room.status = "running";
      room.startsAt = now + COUNTDOWN_MS;
      room.endsAt = rules.pace === "sprint" ? room.startsAt + rules.lastsMs! : undefined;
      break;
    }
    case "again": {
      if (room.status !== "over" || !host) return no(input, "Only the host can bring everyone back.");
      return { room: { ...toLobby(room), version: room.version + 1 } };
    }
    case "leave": {
      if (lobby) room.players = room.players.filter((p) => p !== me);
      else me.left = true;
      if (room.hostId === me.id) passHost(room, now);
      emit(room, { at: now, kind: "left", team: me.team, player: me.id, words: `${me.name} left` });
      if (live && !room.players.some((p) => p.bot === undefined && !p.left)) finish(room, now);
      break;
    }
    case "choose": {
      const value = live && typeof action.value === "string" && action.value.length <= 40 ? (rules.choose?.(room, me, action.value) ?? null) : null;
      if (value === null) return no(input, "You can’t do that just now.");
      me.choice = value;
      break;
    }
    case "next": {
      if (!live || rules.pace !== "sprint" || !me.run || me.run.card !== null) return { room: input };
      // A little early is fine: the browser's clock is not exactly ours.
      if (now < me.run.opensAt - 400) return no(input, "One moment.");
      deal(room, rules, me, now);
      break;
    }
    case "answer": {
      if (!live) return no(input, "This game is not running.");
      if (rules.pace === "sprint") {
        const card = me.run?.card != null && me.run.n === action.n ? room.cards[me.run.card] : undefined;
        if (!card || !card.order.includes(action.optionId)) return no(input, "That question has already been answered.");
        const first = !me.given.some((g) => g.card === me.run!.card);
        sprintAnswer(room, rules, me, action.optionId, now);
        answered = { cardId: card.id, optionId: action.optionId, ok: action.optionId === card.key, first };
        break;
      }
      const { round } = room;
      const at = round ? round.index % room.cards.length : 0;
      const card = room.cards[at];
      if (!round || round.phase !== "question" || round.index !== action.n || me.answer || !card?.order.includes(action.optionId)) return no(input, "That question has closed.");
      const ok = action.optionId === card.key;
      me.answer = { optionId: action.optionId, ok, at: now };
      answered = { cardId: card.id, optionId: action.optionId, ok, first: !me.given.some((g) => g.card === at) };
      if (allIn(room, now)) round.until = Math.min(round.until, now + 700);
      break;
    }
    case "ready": {
      if (!live || room.round?.phase !== "reveal") return { room: input };
      me.ready = true;
      if (allReady(room, now)) room.round.until = Math.min(room.round.until, Math.max(now, room.round.from + REVEAL_MIN_MS));
      break;
    }
    case "cheer": {
      const words = CHEERS[action.index];
      if (!words) return no(input, "You can’t send that.");
      if (now - (me.cheeredAt ?? 0) < 4_000) return no(input, "Give it a moment before the next one.");
      me.cheeredAt = now;
      emit(room, { at: now, kind: "cheer", team: me.team, player: me.id, words });
      break;
    }
  }
  room.version = input.version + 1;
  return { room, answered };
}

/** The same people and teams, ready for another game. Who left is gone; scores start again. */
export function toLobby(room: LiveRoom): LiveRoom {
  return {
    code: room.code, world: room.world, status: "lobby", hostId: room.hostId, level: room.level, classLevel: room.classLevel, subjectId: room.subjectId, topicId: room.topicId,
    teamCount: room.teamCount, seed: room.seed, version: room.version, createdAt: room.createdAt, cards: room.cards, eventCount: room.eventCount,
    game: null,
    feed: [],
    games: room.games + 1,
    screenAt: room.screenAt,
    players: room.players
      .filter((p) => !p.left)
      .map((p) => ({ id: p.id, profileId: p.profileId, name: p.name, team: p.team, bot: p.bot, joinedAt: p.joinedAt, seenAt: p.seenAt, right: 0, wrong: 0, streak: 0, bestStreak: 0, given: [], stat: 0 })),
  };
}
