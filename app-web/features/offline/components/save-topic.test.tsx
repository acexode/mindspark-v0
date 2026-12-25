import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { offlinePack, savedTopic } from "@/tests/helpers/offline-pack";
import { SaveTopic } from "./save-topic";

const device = vi.hoisted(() => ({ state: {} as Record<string, unknown>, saveTopics: vi.fn(async () => {}), removeTopics: vi.fn(async () => {}) }));
vi.mock("../device", () => ({ useOffline: () => device.state, saveTopics: device.saveTopics, removeTopics: device.removeTopics }));
vi.mock("../listing", () => ({ useListing: () => [{ id: offlinePack().id, bytes: 64_000 }] }));
const state = (more = {}) => ({ supported: true, online: true, saved: [], waiting: 0, busy: [], lastSent: null, problem: null, ...more });
const show = () => render(<SaveTopic subjectSlug="maths" topicId={offlinePack().id} name="Sums" />);
beforeEach(() => void (device.state = state()));
afterEach(cleanup);

it("shows nothing where topics can't be saved", () => {
  device.state = state({ supported: false });
  expect(show().container.innerHTML).toBe("");
});

it("says what the first save costs, and saves", () => {
  show();
  expect(screen.getByText(/^64 KB, and up to 1 MB once to set up this/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /^Save to this/ }));
  expect(device.saveTopics).toHaveBeenCalledWith("maths", ["sec.maths.sums"]);
});

it("costs only the topic once something is saved", () => {
  device.state = state({ saved: [savedTopic(undefined, { id: "sec.maths.other" })] });
  show();
  expect(screen.getByText("64 KB. Opens without a connection.")).toBeInTheDocument();
});

it("explains the wait the first time, and counts after that", () => {
  device.state = state({ busy: [{ id: "sec.maths.sums", done: 0, of: 1 }] });
  const view = show();
  expect(screen.getByText(/ready\. This part happens only once\./)).toBeInTheDocument();
  device.state = state({ busy: [{ id: "sec.maths.sums", done: 2, of: 5 }] });
  view.rerender(<SaveTopic subjectSlug="maths" topicId={offlinePack().id} name="Sums" />);
  expect(screen.queryByText(/only once/)).toBeNull();
});

it("removes a saved topic", () => {
  device.state = state({ saved: [savedTopic()] });
  show();
  fireEvent.click(screen.getByRole("button", { name: /^Remove Sums/ }));
  expect(device.removeTopics).toHaveBeenCalledWith(["sec.maths.sums"]);
});
