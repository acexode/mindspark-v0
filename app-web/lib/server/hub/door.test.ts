// @vitest-environment node
import http, { type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { networkInterfaces } from "node:os";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { comesFromHere, openDoor, peopleLately, saysFromHere } from "./door";

const ask = (remoteAddress: string, localAddress: string, host: string) => comesFromHere({ headers: { host }, socket: { remoteAddress, localAddress } });

describe("whether a request comes from the server computer itself", () => {
  it("is told by the connection", () => {
    expect(ask("127.0.0.1", "127.0.0.1", "localhost:3000")).toBe(true);
    expect(ask("::ffff:127.0.0.1", "::ffff:127.0.0.1", "127.0.0.1")).toBe(true);
    expect(ask("::1", "::1", "localhost")).toBe(true);
    expect(ask("::ffff:192.168.1.20", "::ffff:192.168.1.20", "192.168.1.20")).toBe(true);
    expect(ask("::ffff:192.168.1.31", "::ffff:192.168.1.20", "192.168.1.20")).toBe(false);
  });

  it("is not so for a website's name pointed at this computer", () => {
    expect(ask("127.0.0.1", "127.0.0.1", "games.example.com")).toBe(false);
  });
});

describe("the door of a running server", () => {
  let server: http.Server;
  let port = 0;
  let last: IncomingMessage["headers"] = {};
  const get = (headers: Record<string, string>) => fetch(`http://127.0.0.1:${port}/`, { headers }).then((r) => r.text());

  beforeAll(async () => {
    openDoor();
    server = http.createServer((request, response) => {
      last = { ...request.headers };
      response.end("ok");
    });
    await new Promise<void>((done) => server.listen(0, () => done()));
    port = (server.address() as AddressInfo).port;
  });
  afterAll(() => void server.close());

  it("drops what a browser claims about where it is", async () => {
    await get({ "x-forwarded-for": "10.1.1.1", "x-forwarded-proto": "https", "x-forwarded-host": "evil.example", "x-mindspark-here": "guess" });
    expect(last["x-forwarded-for"]).toBeUndefined();
    expect(last["x-forwarded-proto"]).toBeUndefined();
    expect(last["x-forwarded-host"]).toBeUndefined();
    expect(last["x-mindspark-here"]).not.toBe("guess");
    expect(saysFromHere(new Headers({ "x-mindspark-here": String(last["x-mindspark-here"]) }))).toBe(true);
    expect(saysFromHere(new Headers({ "x-mindspark-here": "guess" }))).toBe(false);
    expect(saysFromHere(new Headers())).toBe(false);
  });

  it("counts each browser once", async () => {
    const before = peopleLately();
    for (const who of ["a", "a", "b"]) await get({ cookie: `other=1; mindspark.session_token=${who}.sig` });
    await get({ cookie: "mindspark-session=guest-1" });
    await get({});
    expect(peopleLately() - before).toBe(3);
    expect(peopleLately(Date.now() + 11 * 60_000)).toBe(0);
  });

  it("knows its own network address for itself", async () => {
    const own = Object.values(networkInterfaces()).flatMap((l) => l ?? []).find((i) => i.family === "IPv4" && !i.internal)?.address;
    if (!own) return;
    await fetch(`http://${own}:${port}/`).then((r) => r.text());
    expect(saysFromHere(new Headers({ "x-mindspark-here": String(last["x-mindspark-here"]) }))).toBe(true);
  });
});
