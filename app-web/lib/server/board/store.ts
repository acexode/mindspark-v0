import { createHash, randomUUID } from "node:crypto";
import { emptyDoc, type Board, type BoardDoc, type BoardLink, type Paper } from "@/lib/domain/board/types";
import { byMode } from "@/lib/server/db/by-mode";
import { getDb } from "@/lib/server/db/client";
import { fileDataDir } from "@/lib/server/db/config";
import type { ProfileEraser } from "@/lib/server/erasure/types";
import { createDbBoardRepo, createFileBoardRepo } from "./board-repo";

/**
 * A student's drawing boards: `.dev-data/boards/<profile>/` by default, the `boards` table with `MINDSPARK_STORE=db`.
 * Boards the student makes are theirs until deleted (40 at most). A sketch beside a question, or the drawing of a
 * construction task, belongs to that question: it is found again by its link, and only the newest 40 are kept.
 */
export const MAX_BOARDS = 40;
export const MAX_SKETCHES = 40;

const repo = byMode({ file: () => createFileBoardRepo(fileDataDir), db: () => createDbBoardRepo(getDb) });

const newest = (a: Board, b: Board) => b.updatedAt.localeCompare(a.updatedAt);

export async function listBoards(profileId: string): Promise<Board[]> {
  return (await repo().list(profileId)).sort(newest);
}

export function getBoard(profileId: string, id: string): Promise<Board | null> {
  return repo().get(profileId, id);
}

/** The one board a question or task has: its id follows from the link, so it is never made twice. */
export function linkedId(link: BoardLink): string {
  return `k-${createHash("sha256").update(`${link.kind}|${link.ref}`).digest("hex").slice(0, 24)}`;
}

export async function createBoard(profileId: string, input: { title: string; paper: Paper; doc?: BoardDoc }, now = new Date()): Promise<{ ok: true; board: Board } | { ok: false; reason: "full" }> {
  const own = (await repo().list(profileId)).filter((b) => !b.link);
  if (own.length >= MAX_BOARDS) return { ok: false, reason: "full" };
  const at = now.toISOString();
  const board: Board = { id: `b-${randomUUID().replaceAll("-", "").slice(0, 16)}`, title: input.title, doc: input.doc ?? emptyDoc(input.paper), createdAt: at, updatedAt: at, rev: 1 };
  await repo().insert(profileId, board);
  return { ok: true, board };
}

export interface SaveInput {
  title?: string;
  doc: BoardDoc;
  rev: number;
  link?: BoardLink;
}
export type SaveResult = { ok: true; rev: number } | { ok: false; reason: "stale" | "missing" };

/**
 * Saves a drawing. It must have started from the revision stored now, or it is refused as stale: another tab has
 * saved since, and writing over that would lose work. A linked sketch is made on its first save.
 */
export async function saveBoard(profileId: string, id: string, input: SaveInput, now = new Date()): Promise<SaveResult> {
  const at = now.toISOString();
  if (input.link && linkedId(input.link) !== id) return { ok: false, reason: "missing" };
  if (input.link && input.rev === 0) {
    const board: Board = { id, title: input.title ?? "Sketch", link: input.link, doc: input.doc, createdAt: at, updatedAt: at, rev: 1 };
    if (!(await repo().insert(profileId, board))) return { ok: false, reason: "stale" };
    await dropOldSketches(profileId);
    return { ok: true, rev: 1 };
  }
  let stale = false;
  const saved = await repo().modify(profileId, id, (current) => {
    stale = current.rev !== input.rev;
    return stale ? null : { ...current, title: input.title || current.title, doc: input.doc, updatedAt: at, rev: current.rev + 1 };
  });
  if (saved) return { ok: true, rev: saved.rev };
  return { ok: false, reason: stale ? "stale" : "missing" };
}

async function dropOldSketches(profileId: string): Promise<void> {
  const old = (await repo().list(profileId)).filter((b) => b.link).sort(newest).slice(MAX_SKETCHES);
  if (old.length) await repo().remove(profileId, old.map((b) => b.id));
}

export async function deleteBoard(profileId: string, id: string): Promise<boolean> {
  return (await repo().remove(profileId, [id])) > 0;
}

/** Boards from another device: ids and dates kept, ids already here skipped, the limits still hold. */
export async function restoreBoards(profileId: string, incoming: readonly Board[]): Promise<number> {
  let own = 0;
  let restored = 0;
  for (const b of await repo().list(profileId)) if (!b.link) own += 1;
  for (const board of [...incoming].sort(newest)) {
    if (!board.link && own >= MAX_BOARDS) continue;
    if (!(await repo().insert(profileId, board))) continue;
    if (!board.link) own += 1;
    restored += 1;
  }
  await dropOldSketches(profileId);
  return restored;
}

export function clearBoardsFor(profileId: string): Promise<void> {
  return repo().clear(profileId);
}

/** The board's part in deleting a student (lib/server/erasure). */
export const boardsEraser: ProfileEraser = {
  name: "boards",
  holdsWhat: "drawing boards: everything the student drew, wrote, plotted or constructed, and sketches kept with questions",
  tables: ["boards"],
  erase: clearBoardsFor,
  holds: async (profileId) => (await repo().list(profileId)).length > 0,
};
