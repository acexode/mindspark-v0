import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { inviteLink, reachable } = await import("./address");
const head = (values: Record<string, string>) => new Headers(values);

describe("where an invitation points", () => {
  it("is the host the page was served on", () => {
    expect(inviteLink(head({ host: "learn.example.ng", "x-forwarded-proto": "https" }), { kind: "class", code: "KHM4R7" })).toBe("https://learn.example.ng/join/class/KHM4R7");
    expect(inviteLink(head({ host: "192.168.1.20:3000" }), { kind: "room", code: "ABC34" })).toBe("http://192.168.1.20:3000/join/room/ABC34");
    expect(reachable(head({ host: "learn.example.ng", "x-forwarded-proto": "https,http" }))).toBe("https://learn.example.ng");
  });

  it("is this computer's network address when the page was opened as localhost, and nothing without a network", () => {
    expect(reachable(head({ host: "localhost:3000" }), () => "192.168.43.101")).toBe("http://192.168.43.101:3000");
    expect(reachable(head({ host: "localhost:3000" }), () => null)).toBeNull();
    expect(reachable(head({}))).toBeNull();
  });
});
