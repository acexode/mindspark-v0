import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MockExam } from "./mock-exam";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));

type Props = ComponentProps<typeof MockExam>;
const question = { id: "q1", type: "mcq", stem: "Pick one", difficulty: "easy", options: ["a", "b", "c", "d"].map((id) => ({ id, text: `Choice ${id}` })) };
const sections = [{ subjectId: "sec.test", name: "Test", accent: "#123456", passages: {}, questions: [question] }] as unknown as Props["sections"];

/** What the status line says must be true of the server, however slowly it answers. */
describe("saving an exam's answers", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  function sit() {
    const replies: Array<(result: { ok: boolean }) => void> = [];
    const save = vi.fn<Props["save"]>(() => new Promise((resolve) => replies.push(resolve)));
    const now = new Date().toISOString();
    const deadline = new Date(Date.now() + 3_600_000).toISOString();
    render(<MockExam id="t" title="Mock" examName="the UTME" save={save} submit={vi.fn()} reviewHref="/" candidate="Ada" sections={sections} deadline={deadline} serverNow={now} initialAnswers={{}} initialFlagged={[]} />);
    return {
      save,
      press: (key: string) => fireEvent.keyDown(window, { key }),
      wait: (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms)),
      reply: (n: number, ok = true) => act(async () => replies[n]!({ ok })),
    };
  }
  const saved = () => screen.queryByText("All answers saved");

  it("says saved only once the server has the newest answer", async () => {
    const { save, press, wait, reply } = sit();
    expect(saved()).not.toBeNull();
    press("a");
    expect(saved()).toBeNull();
    await wait(1300);
    press("b");
    await reply(0);
    expect(saved()).toBeNull();
    await wait(1300);
    expect(save).toHaveBeenLastCalledWith("t", { q1: "b" }, []);
    await reply(1);
    expect(saved()).not.toBeNull();
  });

  it("goes by the newest save when two overlap, and sends again after a failure", async () => {
    const { save, press, wait, reply } = sit();
    press("a");
    await wait(1300);
    press("b");
    await wait(1300);
    await reply(0);
    expect(saved()).toBeNull();
    await reply(1, false);
    expect(screen.queryByText("Not saved. Retrying…")).not.toBeNull();
    await wait(20_000);
    expect(save).toHaveBeenCalledTimes(3);
    await reply(2);
    expect(saved()).not.toBeNull();
  });
});
