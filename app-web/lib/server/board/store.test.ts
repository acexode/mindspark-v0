// @vitest-environment node
import { describe, expect, it } from "vitest";
import { emptyDoc, type Board, type BoardLink } from "@/lib/domain/board/types";
import { newProfileId, STORE_MODES, useStoreMode } from "@/tests/helpers/store-modes";
import * as store from "./store";

const line = { id: "l1", k: "line" as const, ink: "blue" as const, w: 0.1, a: { x: 0, y: 0 }, b: { x: 1, y: 1 } };
const drawn = { ...emptyDoc(), items: [line] };
const link: BoardLink = { kind: "question", ref: "sec.mathematics.algebra.linear-equations.q001" };

describe.each(STORE_MODES)("boards (%s)", (mode) => {
  useStoreMode(mode);

  it("makes, saves, lists newest first and deletes", async () => {
    const id = newProfileId();
    const a = await store.createBoard(id, { title: "One", paper: "plain" }, new Date("2026-12-01T08:00:00Z"));
    const b = await store.createBoard(id, { title: "Two", paper: "graph" }, new Date("2026-12-02T08:00:00Z"));
    if (!a.ok || !b.ok) throw new Error("full");
    expect(await store.saveBoard(id, a.board.id, { doc: drawn, rev: 1, title: "First" }, new Date("2026-12-03T08:00:00Z"))).toEqual({ ok: true, rev: 2 });
    const list = await store.listBoards(id);
    expect(list.map((x) => x.title)).toEqual(["First", "Two"]);
    expect(list[0]?.doc.items).toEqual([line]);
    expect(await store.deleteBoard(id, a.board.id)).toBe(true);
    expect(await store.getBoard(id, a.board.id)).toBeNull();
    expect(await store.getBoard(newProfileId(), b.board.id)).toBeNull();
  });

  it("refuses a save that started from an older drawing, and one to nowhere", async () => {
    const id = newProfileId();
    const made = await store.createBoard(id, { title: "Shared", paper: "plain" });
    if (!made.ok) throw new Error("full");
    await store.saveBoard(id, made.board.id, { doc: drawn, rev: 1 });
    expect(await store.saveBoard(id, made.board.id, { doc: emptyDoc(), rev: 1 })).toEqual({ ok: false, reason: "stale" });
    expect((await store.getBoard(id, made.board.id))?.doc.items).toHaveLength(1);
    expect(await store.saveBoard(id, "b-nothinghere", { doc: drawn, rev: 1 })).toEqual({ ok: false, reason: "missing" });
  });

  it("makes a question's sketch on its first save, finds it by the link, and never under a false one", async () => {
    const id = newProfileId();
    const key = store.linkedId(link);
    expect(await store.saveBoard(id, key, { doc: drawn, rev: 0, link })).toEqual({ ok: true, rev: 1 });
    expect(await store.saveBoard(id, key, { doc: drawn, rev: 0, link })).toEqual({ ok: false, reason: "stale" });
    expect(await store.saveBoard(id, "k-0123456789abcdef", { doc: drawn, rev: 0, link })).toEqual({ ok: false, reason: "missing" });
    expect((await store.getBoard(id, key))?.link).toEqual(link);
  });

  it("keeps to its limits: own boards stop, old sketches make room", async () => {
    const id = newProfileId();
    for (let i = 0; i < store.MAX_BOARDS; i += 1) expect((await store.createBoard(id, { title: `${i}`, paper: "plain" })).ok).toBe(true);
    expect(await store.createBoard(id, { title: "one more", paper: "plain" })).toEqual({ ok: false, reason: "full" });
    for (let i = 0; i < store.MAX_SKETCHES + 2; i += 1) {
      const l: BoardLink = { kind: "question", ref: `q.${100 + i}` };
      await store.saveBoard(id, store.linkedId(l), { doc: drawn, rev: 0, link: l }, new Date(1_700_000_000_000 + i * 1000));
    }
    const all = await store.listBoards(id);
    expect(all.filter((b) => b.link)).toHaveLength(store.MAX_SKETCHES);
    expect(await store.getBoard(id, store.linkedId({ kind: "question", ref: "q.100" }))).toBeNull();
  }, 30_000);

  it("restores from a file without touching what is here, and clears everything", async () => {
    const id = newProfileId();
    const at = "2026-12-01T08:00:00.000Z";
    const board: Board = { id: "b-aaaaaaaa", title: "Old", doc: drawn, createdAt: at, updatedAt: at, rev: 4 };
    expect(await store.restoreBoards(id, [board, board])).toBe(1);
    expect(await store.boardsEraser.holds(id)).toBe(true);
    await store.clearBoardsFor(id);
    expect(await store.listBoards(id)).toEqual([]);
  });
});
