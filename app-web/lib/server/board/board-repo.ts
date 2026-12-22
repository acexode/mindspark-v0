import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { and, eq, sql } from "drizzle-orm";
import type { Board } from "@/lib/domain/board/types";
import type { Db } from "@/lib/server/db/client";
import { boards } from "@/lib/server/db/schema";
import { withSessionLock } from "@/lib/server/exams/session-lock";

/** Raw per-profile storage of drawing boards; the limits and the revision rule are in store.ts. */
export interface BoardRepo {
  /** In no particular order. */
  list(profileId: string): Promise<Board[]>;
  get(profileId: string, id: string): Promise<Board | null>;
  /** False, writing nothing, when that id is already there. */
  insert(profileId: string, board: Board): Promise<boolean>;
  /** Reads, changes and writes one board as a unit. Null (writing nothing) when it is missing or `change` says so. */
  modify(profileId: string, id: string, change: (current: Board) => Board | null): Promise<Board | null>;
  remove(profileId: string, ids: readonly string[]): Promise<number>;
  clear(profileId: string): Promise<void>;
}

function safeName(name: string): string {
  if (!/^[A-Za-z0-9_-]+$/.test(name)) throw new Error("Invalid id");
  return name;
}

/** One folder per student and one file per board: a board can be large, and saving one must not rewrite the rest. */
export function createFileBoardRepo(dataDir: () => string): BoardRepo {
  const dirFor = (profileId: string) => path.join(dataDir(), "boards", safeName(profileId));
  const fileFor = (profileId: string, id: string) => path.join(dirFor(profileId), `${safeName(id)}.json`);
  const read = (file: string): Board | null => {
    if (!existsSync(file)) return null;
    try {
      return JSON.parse(readFileSync(file, "utf-8")) as Board;
    } catch {
      return null;
    }
  };
  const write = (profileId: string, board: Board) => {
    mkdirSync(dirFor(profileId), { recursive: true });
    writeFileSync(fileFor(profileId, board.id), `${JSON.stringify(board)}\n`, { mode: 0o600 });
  };
  const locked = <T>(profileId: string, fn: () => T) => withSessionLock(`boards:${safeName(profileId)}`, async () => fn());

  return {
    list: async (profileId) => {
      const dir = dirFor(profileId);
      if (!existsSync(dir)) return [];
      return readdirSync(dir)
        .filter((name) => name.endsWith(".json"))
        .flatMap((name) => read(path.join(dir, name)) ?? []);
    },
    get: async (profileId, id) => read(fileFor(profileId, id)),
    insert: (profileId, board) =>
      locked(profileId, () => {
        if (existsSync(fileFor(profileId, board.id))) return false;
        write(profileId, board);
        return true;
      }),
    modify: (profileId, id, change) =>
      locked(profileId, () => {
        const current = read(fileFor(profileId, id));
        const next = current && change(current);
        if (next) write(profileId, next);
        return next;
      }),
    remove: (profileId, ids) =>
      locked(profileId, () => {
        const here = ids.filter((id) => existsSync(fileFor(profileId, id)));
        for (const id of here) rmSync(fileFor(profileId, id), { force: true });
        return here.length;
      }),
    clear: (profileId) => locked(profileId, () => rmSync(dirFor(profileId), { recursive: true, force: true })),
  };
}

export function createDbBoardRepo(getDb: () => Promise<Db>): BoardRepo {
  const one = (profileId: string, id: string) => and(eq(boards.profileId, profileId), eq(boards.id, id));
  return {
    list: async (profileId) => (await (await getDb()).select({ data: boards.data }).from(boards).where(eq(boards.profileId, profileId))).map((row) => row.data as Board),
    get: async (profileId, id) => {
      const [row] = await (await getDb()).select({ data: boards.data }).from(boards).where(one(profileId, id));
      return (row?.data as Board | undefined) ?? null;
    },
    insert: async (profileId, board) => {
      const made = await (await getDb()).insert(boards).values({ profileId, id: board.id, data: board, createdAt: board.createdAt }).onConflictDoNothing().returning({ id: boards.id });
      return made.length > 0;
    },
    modify: async (profileId, id, change) =>
      (await getDb()).transaction(async (tx) => {
        const [row] = await tx.select({ data: boards.data }).from(boards).where(one(profileId, id)).for("update");
        const next = row ? change(row.data as Board) : null;
        if (next) await tx.update(boards).set({ data: next, updatedAt: sql`now()` }).where(one(profileId, id));
        return next;
      }),
    remove: async (profileId, ids) => {
      let gone = 0;
      for (const id of ids) gone += (await (await getDb()).delete(boards).where(one(profileId, id)).returning({ id: boards.id })).length;
      return gone;
    },
    clear: async (profileId) => {
      await (await getDb()).delete(boards).where(eq(boards.profileId, profileId));
    },
  };
}
