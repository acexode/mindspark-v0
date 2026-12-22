import { advance, finish } from "@/lib/domain/arena-live/engine";
import { touch } from "@/lib/domain/arena-live/act";
import { screenDown, screenUp } from "@/lib/domain/arena-live/screen";
import type { LiveRoom } from "@/lib/domain/arena-live/types";
import { byMode } from "@/lib/server/db/by-mode";
import { getDb } from "@/lib/server/db/client";
import { fileDataDir } from "@/lib/server/db/config";
import type { ProfileEraser } from "@/lib/server/erasure/types";
import { createDbRoomRepo, createFileRoomRepo } from "./room-repo";

/**
 * Live rooms and who is watching them. The stored room is the truth. Each server process keeps the last version it
 * saw of every room someone on it is watching, moves it on when something is due, and looks again now and then in case
 * another server changed it, so a game works across several servers with no message queue.
 */
const repo = byMode({ file: () => createFileRoomRepo(fileDataDir), db: () => createDbRoomRepo(getDb) });

type Watcher = (room: LiveRoom) => void;
interface Watched {
  room: LiveRoom;
  watchers: Set<Watcher>;
  timer: ReturnType<typeof setInterval>;
  ticks: number;
  busy: boolean;
  sentAt: number;
}

/** On globalThis, because Next bundles routes and actions apart: both must see the same watchers. */
const key = Symbol.for("mindspark.arena-live");
type Holder = typeof globalThis & { [key]?: Map<string, Watched> };
const watched = ((globalThis as Holder)[key] ??= new Map<string, Watched>());

const TICK_MS = 250;
const RECHECK_TICKS = 6;

/** Tells every screen here. The version only goes up when there is something to see, so "still here" wakes nobody. */
function publish(room: LiveRoom, always = false): void {
  const w = watched.get(room.code);
  if (!w || room.version < w.room.version) return;
  const news = always || room.version > w.room.version;
  w.room = room;
  if (!news) return;
  w.sentAt = Date.now();
  for (const fn of w.watchers) fn(room);
}

async function tick(code: string): Promise<void> {
  const w = watched.get(code);
  if (!w || w.busy) return;
  w.busy = true;
  try {
    const now = Date.now();
    w.ticks += 1;
    if (w.ticks % RECHECK_TICKS === 0) {
      const stored = await repo().get(code);
      if (stored && stored.version > w.room.version) publish(stored);
    }
    if (advance(w.room, now) !== w.room) await changeRoom(code, (room) => ({ result: null, write: room ?? undefined }), now);
    // A computer's answer lands without the room changing, so the screens are told.
    else if (w.room.round?.phase === "question" && w.room.players.some((p) => p.bot !== undefined && p.answer && p.answer.at > w.sentAt && p.answer.at <= now)) publish(w.room, true);
  } catch (error) {
    console.error("[arena-live] a room could not be moved on:", error instanceof Error ? error.message : String(error));
  } finally {
    w.busy = false;
  }
}

/** Watches a room from this process. The first call is made at once with the room as it is. */
export async function watchRoom(code: string, fn: Watcher): Promise<(() => void) | null> {
  const room = await getRoom(code);
  if (!room) return null;
  let w = watched.get(code);
  if (!w) {
    w = { room, watchers: new Set(), timer: setInterval(() => void tick(code), TICK_MS), ticks: 0, busy: false, sentAt: 0 };
    watched.set(code, w);
  }
  w.watchers.add(fn);
  fn(w.room.version > room.version ? w.room : room);
  return () => {
    w.watchers.delete(fn);
    if (w.watchers.size > 0) return;
    clearInterval(w.timer);
    if (watched.get(code) === w) watched.delete(code);
  };
}

export async function getRoom(code: string): Promise<LiveRoom | null> {
  return repo().get(code);
}

/**
 * Changes a room: it is first brought up to date, then `fn` decides. Every screen watching it here is told; other
 * servers notice within a second or two.
 */
export async function changeRoom<T>(code: string, fn: (room: LiveRoom | null, now: number) => { result: T; write?: LiveRoom }, now = Date.now()): Promise<T> {
  let after: LiveRoom | undefined;
  const result = await repo().change(code, (stored) => {
    const room = stored ? advance(stored, now) : null;
    const out = fn(room, now);
    after = out.write ?? (room && room !== stored ? room : undefined);
    if (after === stored) after = undefined;
    return { result: out.result, write: after };
  });
  if (after) publish(after);
  return result;
}

export async function insertRoom(room: LiveRoom): Promise<boolean> {
  await repo().sweep(room.createdAt);
  return repo().insert(room);
}

/** Still here: called while a screen is open. */
export function keepAlive(code: string, playerId: string): Promise<void> {
  return changeRoom(code, (room, now) => ({ result: undefined, write: room ? touch(room, playerId, now) : undefined }));
}

function markScreen(code: string, up: boolean): Promise<void> {
  return changeRoom(code, (room, now) => ({ result: undefined, write: room ? (up ? screenUp(room, now) : screenDown(room)) : undefined }));
}

/** Big screens open from this process. A page reloading opens its new stream before the old one has quite closed. */
const screens = new Map<string, number>();

/** The host's big screen comes on. The room is told it is off again when the last one closes. */
export async function openScreen(code: string): Promise<{ alive: () => Promise<void>; close: () => Promise<void> }> {
  screens.set(code, (screens.get(code) ?? 0) + 1);
  await markScreen(code, true);
  return {
    alive: () => markScreen(code, true),
    close: async () => {
      const left = (screens.get(code) ?? 1) - 1;
      if (left > 0) return void screens.set(code, left);
      screens.delete(code);
      await markScreen(code, false);
    },
  };
}

/** The live Arena's part in deleting a student: their seat in any room of the last day no longer points at them. */
export const arenaRoomsEraser: ProfileEraser = {
  name: "arena-rooms",
  holdsWhat: "live Arena rooms of the last day: a call sign from our list, the team, and which questions were answered right",
  tables: ["arena_rooms"],
  erase: async (profileId) => {
    for (const code of await repo().holding(profileId)) {
      await changeRoom(code, (room, now) => {
        if (!room) return { result: null };
        const next = structuredClone(room);
        for (const p of next.players) {
          if (p.profileId !== profileId) continue;
          p.profileId = undefined;
          p.left = true;
        }
        if (next.status === "running" && !next.players.some((p) => p.bot === undefined && !p.left)) finish(next, now);
        next.version += 1;
        return { result: null, write: next };
      });
    }
  },
  holds: async (profileId) => (await repo().holding(profileId)).length > 0,
};
