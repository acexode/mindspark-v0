// @vitest-environment node
import net from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { answers, isDown, internetUp, lookAround, resetReachForTests } = await import("./reach");
const { openaiDown } = await import("./reach");

afterEach(() => resetReachForTests());

describe("whether a model can be reached", () => {
  it("is not doubted where nobody is watching", () => {
    expect(isDown("https://api.openai.com/v1")).toBe(false);
    expect(openaiDown()).toBe(false);
    expect(internetUp()).toBe(false);
  });

  it("is known for each address by its port", () => {
    resetReachForTests({ "api.openai.com:443": false, "localhost:11434": true });
    expect(openaiDown()).toBe(true);
    expect(isDown("http://localhost:11434")).toBe(false);
    expect(isDown("not an address")).toBe(false);
  });

  it("asks and remembers: one that listens, one that doesn't", async () => {
    const server = net.createServer((s) => s.destroy());
    const port = await new Promise<number>((done) => server.listen(0, "127.0.0.1", () => done((server.address() as net.AddressInfo).port)));
    expect(await answers("127.0.0.1", port)).toBe(true);
    await lookAround({ OLLAMA_BASE_URL: `http://127.0.0.1:${port}`, CLOUD_AI_BASE_URL: "http://127.0.0.1:1" });
    expect(isDown(`http://127.0.0.1:${port}`)).toBe(false);
    expect(isDown("http://127.0.0.1:1")).toBe(true);
    await new Promise((done) => server.close(done));
    expect(await answers("127.0.0.1", port, 300)).toBe(false);
  });
});
