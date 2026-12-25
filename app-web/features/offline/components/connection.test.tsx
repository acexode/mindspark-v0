import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { savedTopic } from "@/tests/helpers/offline-pack";
import { ConnectionWord, SidebarConnection } from "./connection";

const device = vi.hoisted(() => ({ state: {} as Record<string, unknown> }));
vi.mock("../device", () => ({ useOffline: () => device.state }));
afterEach(cleanup);

it("says nothing in the sidebar while all is well", () => {
  device.state = { supported: true, online: true, saved: [savedTopic()], waiting: 0 };
  const { container } = render(<SidebarConnection />);
  expect(container.textContent).toBe("");
});

it("opens what is saved when the connection goes", () => {
  device.state = { supported: true, online: false, saved: [savedTopic()], waiting: 0 };
  render(<ConnectionWord />);
  expect(screen.getByRole("link", { name: "Offline" })).toHaveAttribute("href", "/saved");
});

it("never offers a page that would not open", () => {
  device.state = { supported: true, online: false, saved: [], waiting: 0 };
  render(<SidebarConnection />);
  expect(screen.getByText("Your place is kept")).toBeInTheDocument();
  expect(screen.queryByRole("link")).toBeNull();
});

it("adds nothing where topics can't be saved", () => {
  device.state = { supported: false, online: false, saved: [], waiting: 0 };
  const { container } = render(<SidebarConnection />);
  expect(container.textContent).toBe("");
  render(<ConnectionWord />);
  expect(screen.getByText("Offline").closest("[data-news]")).toBeNull();
});

it("says what is waiting once back online", () => {
  device.state = { supported: true, online: true, saved: [], waiting: 4 };
  render(<ConnectionWord />);
  expect(screen.getByRole("link", { name: "4 to send" })).toBeInTheDocument();
});
