import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { SaveDialog } from "./save-dialog";

const listing = vi.hoisted(() => ({ value: null as unknown }));
vi.mock("../device", () => ({ useOffline: () => ({ supported: true, online: true, saved: [], waiting: 0, busy: [], lastSent: null, problem: null }), saveTopics: vi.fn() }));
vi.mock("../listing", () => ({ useListing: () => listing.value }));
beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
});
afterEach(cleanup);
const show = () => render(<SaveDialog open onClose={() => {}} subjectSlug="maths" name="Maths" noun="topic" device="phone" />);

it("is not done while it is still finding out", () => {
  listing.value = null;
  show();
  expect(screen.getByText(/^Finding out what can be saved/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  expect(screen.queryByRole("button", { name: "Done" })).toBeNull();
});

it("says so when it could not find out", () => {
  listing.value = "unknown";
  show();
  expect(screen.getByText(/could not be opened/)).toBeInTheDocument();
  expect(screen.queryByText(/^Finding out/)).toBeNull();
});
