import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { offlinePack, savedTopic } from "@/tests/helpers/offline-pack";
import type { OfflinePack } from "@/lib/domain/offline/types";
import type { OfflineState } from "../device";
import { OfflineApp } from "./offline-app";

/** The device, played by hand: what is saved, and what is recorded. */
const device = vi.hoisted(() => ({ packs: [] as unknown[], record: vi.fn(async () => {}), state: {} as Record<string, unknown> }));
vi.mock("../device", () => ({
  useOffline: () => device.state,
  findTopic: async (subject: string, topic: string) => (device.packs as OfflinePack[]).find((p) => p.subject.slug === subject && p.topic.slug === topic) ?? null,
  isOpen: async (pack: OfflinePack) => !pack.lockedBy,
  practised: async () => [],
  record: device.record,
  sendNow: vi.fn(async () => {}),
  dismissSent: vi.fn(),
}));

const second = offlinePack({ id: "sec.maths.sets", topic: { slug: "sets", name: "Sets", summary: "", order: 2 }, lockedBy: { topicId: "sec.maths.sums", name: "Sums" } });
const state = (more: Partial<OfflineState> = {}) => ({ supported: true, online: false, saved: [savedTopic(), savedTopic(second)], waiting: 0, busy: [], lastSent: null, problem: null, ...more });

function open(address: string) {
  window.history.replaceState(null, "", address);
  return render(<OfflineApp />);
}

beforeEach(() => {
  window.scrollTo = vi.fn() as typeof window.scrollTo;
  device.packs = [offlinePack(), second];
  device.state = state();
  device.record.mockClear();
});
afterEach(cleanup);

it("shows what is saved, and moves about without the server", async () => {
  open("/home");
  fireEvent.click(await screen.findByRole("link", { name: /^Sums/ }));
  expect(window.location.pathname).toBe("/library/maths/sums");
  const heading = await screen.findByRole("heading", { level: 1, name: "Sums" });
  await waitFor(() => expect(heading).toHaveFocus());
  expect(document.title).toBe("Sums · Mindspark");
});

it("follows the back button", async () => {
  open("/library/maths/sums");
  await screen.findByRole("heading", { level: 1, name: "Sums" });
  act(() => {
    window.history.replaceState(null, "", "/tutor");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  expect(await screen.findByRole("heading", { level: 1, name: "The tutor needs a connection" })).toBeVisible();
});

it("says kindly when a page was never saved, and offers what was", async () => {
  open("/learn/physics/motion/linear-motion");
  expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent(/^Linear motion isn.t on this/);
  expect(screen.getByRole("link", { name: /^Sums/ })).toBeVisible();
});

it("notes a lesson once and marks its check here", async () => {
  open("/learn/maths/sums/adding");
  await screen.findByRole("heading", { level: 1, name: "All about adding" });
  expect(device.record).toHaveBeenCalledTimes(1);
  expect(device.record).toHaveBeenCalledWith({ k: "lesson", sub: "sec.maths.sums.adding" });
  fireEvent.click(screen.getByText("Wrong one"));
  fireEvent.click(screen.getByRole("button", { name: "Check answer" }));
  expect(await screen.findByText("Why adding 1 is so.")).toBeVisible();
  expect(device.record).toHaveBeenLastCalledWith(expect.objectContaining({ k: "answer", q: "sec.maths.sums.adding.q001", opt: "b", src: "lesson" }));
});

it("keeps a locked topic closed", async () => {
  open("/practice/maths/sets");
  expect(await screen.findByRole("heading", { name: "Opens after Sums" })).toBeVisible();
  expect(screen.queryByRole("button", { name: "Check answer" })).toBeNull();
});

it("plays a whole topic to its score without making up mastery or XP", async () => {
  open("/practice/maths/sums");
  for (let n = 1; n <= 3; n += 1) {
    fireEvent.click(await screen.findByText("Right one"));
    fireEvent.click(screen.getByRole("button", { name: "Check answer" }));
    // A newer copy arriving in the middle changes nothing.
    if (n === 1) device.packs = [offlinePack({ version: "v2" }), second];
    fireEvent.click(await screen.findByRole("button", { name: n === 3 ? "Finish session" : "Next question" }));
  }
  expect(await screen.findByText("3/3")).toBeVisible();
  const events = (device.record.mock.calls as unknown as [{ k: string; session: string }][]).map(([event]) => event);
  expect(events.map((event) => event.k)).toEqual(["answer", "answer", "answer", "finished"]);
  expect(new Set(events.map((event) => event.session)).size).toBe(1);
  expect(within(screen.getByRole("main")).queryByText(/XP/)).toBeNull();
  expect(screen.getByText(/They are added to your progress when you are back online/)).toBeVisible();
});

it("does not count practice of one lesson as the whole topic", async () => {
  open("/practice/maths/sums?subtopic=taking");
  fireEvent.click(await screen.findByText("Right one"));
  fireEvent.click(screen.getByRole("button", { name: "Check answer" }));
  fireEvent.click(await screen.findByRole("button", { name: "Finish session" }));
  await screen.findByText("1/1");
  expect(device.record).toHaveBeenCalledTimes(1);
});

it("offers the full page once the connection is back, and leaves the question alone", async () => {
  const view = open("/practice/maths/sums");
  await screen.findByRole("button", { name: "Check answer" });
  device.state = state({ online: true, lastSent: { upTo: 9, answers: 12, correct: 9, lessons: 0, xp: 85, opened: ["Sets"], skipped: 0 } as unknown as OfflineState["lastSent"] });
  view.rerender(<OfflineApp />);
  expect(await screen.findByText("12 answers sent. +85 XP. Sets is open now.")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Check answer" })).toBeInTheDocument();
});
