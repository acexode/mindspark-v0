import { act, join } from "./act";
import { advance } from "./engine";
import { buildLiveView, type LiveView } from "./live-view";
import { COUNTDOWN_MS, type LiveRoom, type RoomCard, type WorldId } from "./types";

/**
 * A game between computers, for the Arena's front page: the real rules playing themselves, so a world is shown exactly
 * as it is. No questions are needed because nobody sees them.
 */
const HOST = "nobody";
const CARDS: RoomCard[] = Array.from({ length: 60 }, (_, i) => ({ id: `poster-${i}`, difficulty: ((i % 3) + 1) as 1 | 2 | 3, order: ["a", "b", "c", "d"], key: "a", graceMs: 2_000, limitMs: 9_000 }));

/** A game already this far along. */
const INTO_MS = 80_000;

export function posterRoom(world: WorldId, now: number, into = INTO_MS): LiveRoom {
  // Sky Cities is shown with all four of its cities; elsewhere three sides are easier to read.
  const teams = world === "sky-cities" ? 4 : 3;
  const crew = 4;
  const start = now - into - COUNTDOWN_MS;
  let room: LiveRoom = {
    code: "", world, status: "lobby", hostId: HOST, level: "", classLevel: "", subjectId: "", teamCount: teams, players: [], seed: `poster:${world}`, version: 0, createdAt: start,
    cards: CARDS, game: null, feed: [], eventCount: 0, games: 0,
  };
  room = join(room, HOST, HOST, start).room;
  for (let i = 1; i < teams * crew; i++) room = act(room, HOST, { do: "add-bot", team: i % teams, level: i % 2 ? "strong" : "fair" }, start).room;
  room = act(room, HOST, { do: "start" }, start).room;
  // The seat that opened the room plays like the rest.
  room = { ...room, players: room.players.map((p) => ({ ...p, bot: p.bot ?? 0.7, profileId: undefined })) };
  return movePoster(room, now);
}

export function movePoster(room: LiveRoom, now: number): LiveRoom {
  return advance({ ...room, players: room.players.map((p) => ({ ...p, seenAt: now })) }, now);
}

export function posterView(room: LiveRoom, now: number): LiveView {
  return buildLiveView(room, "", false, "", () => null, now);
}
