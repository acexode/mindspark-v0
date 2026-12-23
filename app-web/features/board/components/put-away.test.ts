import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyDoc, type BoardLink } from "@/lib/domain/board/types";
import { BoardStore } from "../engine/board";
import { takeBack, wasDrawn } from "./put-away";
import { useAutosave } from "./use-autosave";

const doc = (text: string) => ({ ...emptyDoc("plain"), items: [{ id: "i1", k: "text" as const, x: 0, y: 0, text, size: 1, ink: "ink" as const }] }) as unknown as ReturnType<typeof emptyDoc>;
const textOf = (d: unknown) => (d as { items: { text: string }[] }).items[0]?.text;

/** One reply per save, given when the test says so. */
let saves: { body: { doc: unknown; rev: number }; reply: (ok: boolean) => void }[] = [];

function draw(link: BoardLink) {
  const board = new BoardStore(emptyDoc("plain"));
  const target = { id: "s-1", rev: 0, link };
  const hook = renderHook(() => useAutosave(board, target, "Sketch"));
  return { board, close: hook.unmount };
}

beforeEach(() => {
  vi.useFakeTimers();
  saves = [];
  vi.stubGlobal("fetch", (_url: string, init: { body: string }) =>
    new Promise((resolve, reject) => {
      saves.push({
        body: JSON.parse(init.body),
        reply: (ok) => (ok ? resolve(new Response(JSON.stringify({ ok: true, rev: saves.length }), { status: 200 })) : reject(new Error("offline"))),
      });
    }),
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const settle = () => act(async () => void (await vi.advanceTimersByTimeAsync(0)));

describe("a sketch put away for the next question", () => {
  it("is waited for when the student comes straight back", async () => {
    const link: BoardLink = { kind: "question", ref: "q.one" };
    const { board, close } = draw(link);
    act(() => board.commit(doc("arc"), "Drawn."));
    close();
    await settle();
    expect(textOf(saves[0]!.body.doc)).toBe("arc");
    let back: unknown = "waiting";
    void takeBack(link).then((r) => (back = r));
    await settle();
    expect(back).toBe("waiting");
    saves[0]!.reply(true);
    await settle();
    expect(back).toBeNull();
    expect(wasDrawn(link)).toBe(true);
  });

  it("sends the strokes made while an earlier save was on its way", async () => {
    const link: BoardLink = { kind: "question", ref: "q.two" };
    const { board, close } = draw(link);
    act(() => board.commit(doc("first"), "Drawn."));
    await act(async () => void (await vi.advanceTimersByTimeAsync(2_000)));
    expect(saves).toHaveLength(1);
    act(() => board.commit(doc("second"), "Drawn."));
    close();
    saves[0]!.reply(true);
    await settle();
    expect(saves).toHaveLength(2);
    expect(textOf(saves[1]!.body.doc)).toBe("second");
    saves[1]!.reply(true);
    await settle();
  });

  it("gives the drawing back when it never reached the server, and stops trying itself", async () => {
    const link: BoardLink = { kind: "question", ref: "q.three" };
    const { board, close } = draw(link);
    act(() => board.commit(doc("kept"), "Drawn."));
    close();
    await settle();
    saves[0]!.reply(false);
    await settle();
    const back = await takeBack(link);
    expect(textOf(back?.doc)).toBe("kept");
    // Asked twice before it opens (closed again while it waited): the drawing is still there to give.
    expect(textOf((await takeBack(link))?.doc)).toBe("kept");
    await act(async () => void (await vi.advanceTimersByTimeAsync(20_000)));
    expect(saves).toHaveLength(1);
    draw(link);
    expect(await takeBack(link)).toBeNull();
  });
});
