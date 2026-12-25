import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useExamRecording, type SaveAction } from "./use-exam-recording";

/** What the status line says must be true of the server, however slowly it answers. */
describe("saving an exam's answers", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  function sitting() {
    const replies: Array<(result: { ok: boolean }) => void> = [];
    const save = vi.fn<SaveAction>(() => new Promise<{ ok: boolean }>((resolve) => replies.push(resolve)));
    const flagged = new Set<string>();
    const hook = renderHook(({ answers }: { answers: Record<string, string> }) => useExamRecording({ id: "t", questionId: "q1", answers, flagged, save }), { initialProps: { answers: {} } });
    const answer = (answers: Record<string, string>) => {
      hook.result.current.dirty.current = true;
      hook.rerender({ answers });
    };
    const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
    const reply = (n: number, ok = true) => act(async () => replies[n]!({ ok }));
    return { save, answer, wait, reply, state: () => hook.result.current.saveState };
  }

  it("doesn't say saved while something answered since is still unsent, or still on its way", async () => {
    const { save, answer, wait, reply, state } = sitting();
    answer({ q1: "a" });
    await wait(1300);
    answer({ q1: "a", q2: "b" });
    await reply(0);
    expect(state()).toBe("saving");
    await wait(1300);
    expect(save).toHaveBeenLastCalledWith("t", { q1: "a", q2: "b" }, []);
    expect(state()).toBe("saving");
    await reply(1);
    expect(state()).toBe("saved");
  });

  it("goes by the newest save when two overlap, and sends again after a failure", async () => {
    const { save, answer, wait, reply, state } = sitting();
    answer({ q1: "a" });
    await wait(1300);
    answer({ q1: "a", q2: "b" });
    await wait(1300);
    await reply(0);
    expect(state()).toBe("saving");
    await reply(1, false);
    expect(state()).toBe("offline");
    await wait(20_000);
    expect(save).toHaveBeenCalledTimes(3);
    await reply(2);
    expect(state()).toBe("saved");
  });
});
