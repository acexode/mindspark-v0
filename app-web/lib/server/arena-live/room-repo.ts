import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { eq, lt, sql } from "drizzle-orm";
import { ROOM_LIFE_MS, type LiveRoom } from "@/lib/domain/arena-live/types";
import { inTransaction, type Db } from "@/lib/server/db/client";
import { arenaRooms } from "@/lib/server/db/schema";
import { withSessionLock } from "@/lib/server/exams/session-lock";

/** Raw storage of live rooms, one value per code. The rules are in lib/domain/arena-live. */
export interface RoomRepo {
  get(code: string): Promise<LiveRoom | null>;
  /** False when the code is taken. */
  insert(room: LiveRoom): Promise<boolean>;
  /**
   * Reads a room, lets `fn` decide, and writes `write` if there is one, as a unit: an in-process lock for files, the
   * row's lock in the database.
   */
  change<T>(code: string, fn: (room: LiveRoom | null) => { result: T; write?: LiveRoom }): Promise<T>;
  /** Deletes rooms past their day. */
  sweep(now: number): Promise<void>;
  /** Codes of rooms this profile is, or was, in. */
  holding(profileId: string): Promise<string[]>;
}

const CODE = /^[A-Z0-9]{5}$/;

export function createFileRoomRepo(dataDir: () => string): RoomRepo {
  const dir = () => path.join(dataDir(), "arena-rooms");
  const fileFor = (code: string) => {
    if (!CODE.test(code)) throw new Error("Invalid room code");
    return path.join(dir(), `${code}.json`);
  };
  const read = (code: string): LiveRoom | null => {
    const file = fileFor(code);
    if (!existsSync(file)) return null;
    try {
      return JSON.parse(readFileSync(file, "utf-8")) as LiveRoom;
    } catch {
      return null;
    }
  };
  const write = (room: LiveRoom) => {
    mkdirSync(dir(), { recursive: true });
    writeFileSync(fileFor(room.code), JSON.stringify(room), { mode: 0o600 });
  };
  const codes = () => (existsSync(dir()) ? readdirSync(dir()).flatMap((f) => (CODE.test(f.slice(0, -5)) ? [f.slice(0, -5)] : [])) : []);
  return {
    get: async (code) => read(code),
    insert: async (room) => {
      if (existsSync(fileFor(room.code))) return false;
      write(room);
      return true;
    },
    change: (code, fn) =>
      withSessionLock(`arena-room:${code}`, async () => {
        const out = fn(read(code));
        if (out.write) write(out.write);
        return out.result;
      }),
    sweep: async (now) => {
      for (const code of codes()) {
        const room = read(code);
        if (!room || now - room.createdAt > ROOM_LIFE_MS) rmSync(fileFor(code), { force: true });
      }
    },
    holding: async (profileId) => codes().filter((code) => read(code)?.players.some((p) => p.profileId === profileId)),
  };
}

export function createDbRoomRepo(getDb: () => Promise<Db>): RoomRepo {
  return {
    get: async (code) => {
      const [row] = await (await getDb()).select({ data: arenaRooms.data }).from(arenaRooms).where(eq(arenaRooms.code, code));
      return row ? (row.data as LiveRoom) : null;
    },
    insert: async (room) => {
      const made = await (await getDb())
        .insert(arenaRooms)
        .values({ code: room.code, data: room, version: room.version, expiresAt: new Date(room.createdAt + ROOM_LIFE_MS).toISOString() })
        .onConflictDoNothing()
        .returning({ code: arenaRooms.code });
      return made.length > 0;
    },
    change: (code, fn) =>
      inTransaction(async () => {
        const db = await getDb();
        const [row] = await db.select({ data: arenaRooms.data }).from(arenaRooms).where(eq(arenaRooms.code, code)).for("update");
        const out = fn(row ? (row.data as LiveRoom) : null);
        if (out.write) await db.update(arenaRooms).set({ data: out.write, version: out.write.version }).where(eq(arenaRooms.code, code));
        return out.result;
      }),
    sweep: async (now) => {
      await (await getDb()).delete(arenaRooms).where(lt(arenaRooms.expiresAt, new Date(now).toISOString()));
    },
    holding: async (profileId) => {
      const rows = await (await getDb())
        .select({ code: arenaRooms.code })
        .from(arenaRooms)
        .where(sql`${arenaRooms.data}->'players' @> ${JSON.stringify([{ profileId }])}::jsonb`);
      return rows.map((r) => r.code);
    },
  };
}
