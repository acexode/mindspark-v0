import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

vi.mock("server-only", () => ({}));
afterEach(() => vi.unstubAllEnvs());

describe("the offline worker's address", () => {
  it("brings the worker of this build", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("MINDSPARK_BUILD", "abc");
    const reply = GET();
    expect(reply.headers.get("content-type")).toContain("text/javascript");
    expect(reply.headers.get("cache-control")).toContain("no-store");
    expect(await reply.text()).toBe('self.MINDSPARK_BUILD = "abc";\nimportScripts("/offline-worker.js?build=abc");\n');
  });

  it("brings one that removes itself where offline study is not offered, and in development", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("MINDSPARK_MODE", "hub");
    expect(await GET().text()).toContain("registration.unregister()");
    vi.stubEnv("MINDSPARK_MODE", "hosted");
    vi.stubEnv("NODE_ENV", "development");
    expect(await GET().text()).toContain("registration.unregister()");
  });
});
