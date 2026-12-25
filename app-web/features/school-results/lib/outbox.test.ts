import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Outbox, type Answer } from "./outbox";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** A server that answers when told to. */
function slow() {
  const calls: Array<{ batch: Record<string, number>; answer: (a: Answer) => void; lose: () => void }> = [];
  const send = (batch: ReadonlyMap<string, number>) => new Promise<Answer>((resolve, reject) => calls.push({ batch: Object.fromEntries(batch), answer: resolve, lose: () => reject(new Error("offline")) }));
  return { calls, send };
}
const tick = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

describe("the outbox", () => {
  it("waits for a pause in the typing, then sends it together", async () => {
    const { calls, send } = slow();
    const box = new Outbox({ send, quietMs: 700 });
    box.put("a", 1);
    await tick(500);
    box.put("b", 2);
    await tick(500);
    expect(calls).toHaveLength(0);
    await tick(200);
    expect(calls[0]!.batch).toEqual({ a: 1, b: 2 });
    expect(box.state()).toMatchObject({ status: "sending", pending: 2 });
    calls[0]!.answer({ ok: true });
    await tick();
    expect(box.state()).toEqual({ status: "idle", pending: 0, message: null });
  });

  it("never calls something saved that was typed while the last batch was on its way", async () => {
    const { calls, send } = slow();
    const box = new Outbox({ send, quietMs: 0 });
    box.put("a", 1);
    await tick();
    box.put("a", 2);
    calls[0]!.answer({ ok: true });
    await tick();
    expect(calls[1]!.batch).toEqual({ a: 2 });
    expect(box.state().pending).toBe(1);
    calls[1]!.answer({ ok: true });
    await tick();
    expect(box.state().pending).toBe(0);
  });

  it("keeps what was lost, says so, tries again by itself, and at once when asked", async () => {
    const { calls, send } = slow();
    const kept: number[] = [];
    const box = new Outbox({ send, quietMs: 0, retryMs: [1000, 5000], keep: (m) => void kept.push(m.size) });
    box.put("a", 1);
    await tick();
    calls[0]!.lose();
    await tick();
    expect(box.state()).toMatchObject({ status: "lost", pending: 1 });
    await tick(1000);
    calls[1]!.lose();
    await tick(10);
    expect(calls).toHaveLength(2);
    box.retry();
    await tick();
    calls[2]!.answer({ ok: true });
    await tick();
    expect(box.state()).toMatchObject({ status: "idle", pending: 0 });
    expect(kept.at(-1)).toBe(0);
  });

  it("stops when the sheet is closed, with everything still in hand", async () => {
    const { calls, send } = slow();
    const box = new Outbox({ send, quietMs: 0 });
    box.put("a", 1);
    await tick();
    calls[0]!.answer({ ok: false, stop: true, message: "Handed in" });
    await tick();
    box.put("b", 2);
    await tick(60_000);
    expect(calls).toHaveLength(1);
    expect(box.state()).toEqual({ status: "stopped", pending: 2, message: "Handed in" });
    expect(await box.flush()).toBe(false);
    box.retry();
    await tick();
    expect(calls[1]!.batch).toEqual({ a: 1, b: 2 });
  });

  it("flush waits for the one on its way and what was typed after it", async () => {
    const { calls, send } = slow();
    const box = new Outbox({ send, quietMs: 700 });
    box.put("a", 1);
    await tick(700);
    box.put("b", 2);
    const done = box.flush();
    calls[0]!.answer({ ok: true });
    await tick();
    calls[1]!.answer({ ok: true });
    expect(await done).toBe(true);
    expect(calls[1]!.batch).toEqual({ b: 2 });
  });

  it("flush says no when the connection is down, or the server refuses, instead of going round for ever", async () => {
    const lost = new Outbox({ send: () => Promise.reject(new Error("offline")), quietMs: 0 });
    lost.put("a", 1);
    expect(await lost.flush()).toBe(false);
    const refused = new Outbox({ send: () => Promise.resolve({ ok: false, stop: false, message: "Too long" } as const), quietMs: 0 });
    refused.put("a", 1);
    expect(await refused.flush()).toBe(false);
    expect(refused.state()).toMatchObject({ status: "refused", message: "Too long", pending: 1 });
  });
});
