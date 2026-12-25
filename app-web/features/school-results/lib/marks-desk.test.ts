import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Marks } from "@/lib/domain/school-results/types";
import { sameMark } from "@/lib/domain/school-results/work-out";
import type { SaveMarks, SentCell } from "@/lib/server/school-results/marks";
import { cellId, MarksDesk, type Kept } from "./marks-desk";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());
/** One millisecond more than nothing: a timer of 0 set while the clock stands still waits for it to move. */
const tick = (ms = 1) => vi.advanceTimersByTimeAsync(ms);
const parts = [{ key: "t", name: "Test", max: 40 }, { key: "x", name: "Exam", max: 60 }];
const A = cellId("a", "t");

/** A school that behaves like lib/server/school-results/marks.ts, and can lose the way there or the way back. */
function school(start: Record<string, Marks> = {}) {
  const has: Record<string, Marks> = structuredClone(start);
  const wire = { off: "", down: false, loseAnswer: false, closed: false, calls: 0 };
  const send = async (cells: SentCell[]): Promise<SaveMarks> => {
    wire.calls += 1;
    if (wire.down) throw new Error("offline");
    if (wire.closed) return { ok: false, closed: true, message: "This subject has been handed in." };
    const clashes: Extract<SaveMarks, { ok: true }>["clashes"] = [];
    for (const c of cells) {
      if (c.studentId === wire.off) continue;
      const there = has[c.studentId]?.[c.partKey] ?? null;
      if (sameMark(there, c.now)) continue;
      if (!sameMark(there, c.was)) clashes.push({ studentId: c.studentId, partKey: c.partKey, theirs: there });
      else has[c.studentId] = { ...has[c.studentId], [c.partKey]: c.now };
    }
    if (wire.loseAnswer) throw new Error("lost");
    return { ok: true, marks: structuredClone(has), clashes, gone: cells.some((c) => c.studentId === wire.off) ? [wire.off] : [] };
  };
  return { has, wire, send };
}
function desk(s: ReturnType<typeof school>, kept: Kept = {}, closed = false) {
  const store: { kept: Kept } = { kept };
  return { store, desk: new MarksDesk({ parts, students: ["a", "b"], saved: structuredClone(s.has), kept, send: s.send, keep: (k) => (store.kept = k), closed, quietMs: 0 }) };
}

describe("typing marks", () => {
  it("saves what can be read, and keeps what can't in the cell without sending it", async () => {
    const s = school();
    const { desk: d } = desk(s);
    d.type(A, "abs");
    d.type(cellId("b", "t"), "41");
    d.leave(A);
    expect(d.textOf(A)).toBe("Abs");
    await tick();
    expect(s.has).toEqual({ a: { t: "absent" } });
    expect(d.unread()).toEqual([cellId("b", "t")]);
    expect(d.textOf(cellId("b", "t"))).toBe("41");
    expect(d.get().typed.a).toEqual({});
  });

  it("holds a wrong number back even when a good one was waiting to go", async () => {
    const s = school();
    const { desk: d } = desk(s);
    d.type(A, "4");
    d.type(A, "44");
    await tick();
    expect(s.wire.calls).toBe(0);
  });

  it("shows two people's marks together, and asks when both wrote in one cell", async () => {
    const s = school({ a: { t: 10 } });
    const { desk: d } = desk(s);
    s.has.a!.t = 14;
    s.has.b = { x: 50 };
    d.type(A, "12");
    await tick();
    expect(d.get().clashes).toEqual([{ id: A, mine: 12, theirs: 14 }]);
    expect(d.textOf(A)).toBe("12");
    expect(d.textOf(cellId("b", "x"))).toBe("50");
    d.settle(d.get().clashes[0]!, "mine");
    await tick();
    expect(s.has.a!.t).toBe(12);
    expect(d.get().clashes).toEqual([]);
  });

  it("can take the other person's instead", async () => {
    const s = school({ a: { t: 10 } });
    const { desk: d, store } = desk(s);
    s.has.a!.t = 14;
    d.type(A, "12");
    await tick();
    expect(store.kept[A]).toBeDefined(); // still kept until it is settled
    d.settle(d.get().clashes[0]!, "theirs");
    expect(d.textOf(A)).toBe("14");
    expect(store.kept).toEqual({});
    expect(s.has.a!.t).toBe(14);
  });

  it("doesn't mistake its own mark for somebody else's when only the answer was lost", async () => {
    const s = school();
    const { desk: d } = desk(s);
    s.wire.loseAnswer = true;
    d.type(A, "12");
    await tick();
    expect(d.outbox.state().status).toBe("lost");
    s.wire.loseAnswer = false;
    d.type(A, "13");
    await tick();
    await tick();
    await tick();
    expect(d.get().clashes).toEqual([]);
    expect(s.has.a!.t).toBe(13);
    expect(d.outbox.state().pending).toBe(0);
  });

  it("puts a mark back even if the change to it may have arrived", async () => {
    const s = school({ a: { t: 10 } });
    const { desk: d } = desk(s);
    s.wire.loseAnswer = true;
    d.type(A, "12");
    await tick();
    s.wire.loseAnswer = false;
    d.type(A, "10");
    await tick();
    await tick();
    await tick();
    expect(s.has.a!.t).toBe(10);
    expect(d.textOf(A)).toBe("10");
  });

  it("keeps everything on this computer while the connection is down, and sends it from a new page", async () => {
    const s = school();
    const one = desk(s);
    s.wire.down = true;
    one.desk.type(A, "12");
    await tick();
    expect(one.store.kept).toEqual({ [A]: { was: null, now: 12 } });
    one.desk.outbox.close();
    s.wire.down = false;
    const two = desk(s, one.store.kept);
    expect(two.desk.textOf(A)).toBe("12");
    await tick();
    expect(s.has.a!.t).toBe(12);
    expect(two.store.kept).toEqual({});
  });

  it("says so when a student has left the class list, and keeps what was typed on the screen", async () => {
    const s = school();
    const { desk: d } = desk(s);
    s.wire.off = "a";
    d.type(A, "12");
    d.type(cellId("b", "t"), "13");
    await tick();
    expect(d.get().gone).toEqual(["a"]);
    expect(d.textOf(A)).toBe("12");
    expect(s.has).toEqual({ b: { t: 13 } });
  });

  it("asks about a kept mark when the cell has changed since", () => {
    const { desk: d } = desk(school({ a: { t: 20 } }), { [A]: { was: null, now: 12 }, "gone|t": { was: null, now: 3 } });
    expect(d.get().clashes).toEqual([{ id: A, mine: 12, theirs: 20 }]);
  });

  it("loses nothing when somebody hands the subject in meanwhile", async () => {
    const s = school();
    const { desk: d, store } = desk(s);
    s.wire.closed = true;
    d.type(A, "12");
    await tick();
    expect(d.outbox.state()).toMatchObject({ status: "stopped", pending: 1 });
    expect(store.kept[A]!.now).toBe(12);
    s.wire.closed = false;
    d.outbox.retry();
    await tick();
    expect(s.has.a!.t).toBe(12);
  });
});
