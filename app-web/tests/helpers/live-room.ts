import { act, join, type LiveAction } from "@/lib/domain/arena-live/act";
import { advance } from "@/lib/domain/arena-live/engine";
import { COUNTDOWN_MS, type LiveRoom, type RoomCard, type WorldId } from "@/lib/domain/arena-live/types";

/** A live room with no server: people join as "p0", "p1"…, dealt round the teams in turn. Option "a" is always right. */
export const T0 = 1_000_000;

export function cards(n = 60): RoomCard[] {
  return Array.from({ length: n }, (_, i) => ({ id: `q${i}`, difficulty: ((i % 3) + 1) as 1 | 2 | 3, order: ["b", "a", "d", "c"], key: "a", graceMs: 3_000, limitMs: 20_000 }));
}

export function lobby(world: WorldId, people = 2, teamCount = 2): LiveRoom {
  let room: LiveRoom = {
    code: "ABCDE", world, status: "lobby", hostId: "p0", level: "secondary", classLevel: "SS2", subjectId: "s", teamCount, players: [], seed: "seed", version: 0, createdAt: T0,
    cards: cards(), game: null, feed: [], eventCount: 0, games: 0,
  };
  for (let i = 0; i < people; i++) room = join(room, `profile-${i}`, `p${i}`, T0).room;
  return room;
}

/** Does something and fails loudly if it is refused. */
export function must(room: LiveRoom, who: string, action: LiveAction, now: number): LiveRoom {
  const out = act(room, who, action, now);
  if (out.error) throw new Error(`${action.do}: ${out.error}`);
  return out.room;
}

/** Past the countdown. Returns the room and the moment play begins. */
export function started(room: LiveRoom, now = T0): { room: LiveRoom; now: number } {
  const at = now + COUNTDOWN_MS;
  return { room: advance(must(room, "p0", { do: "start" }, now), at), now: at };
}

/** Everyone who is a person is heard from, so nobody counts as away in a long simulated game. */
export function alive(room: LiveRoom, now: number): LiveRoom {
  return { ...room, players: room.players.map((p) => (p.bot === undefined ? { ...p, seenAt: now } : p)) };
}
