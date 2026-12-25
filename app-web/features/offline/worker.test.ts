import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The offline worker, run in a sandbox with a pretend browser. The real browser is in tests/e2e/offline-engine.spec.ts;
 * here are the cases that are hard to bring about there: a half-finished install, a proxy's error page, what is left alone.
 */
const SOURCE = readFileSync(path.join(process.cwd(), "public/offline-worker.js"), "utf-8");
const ORIGIN = "https://mindspark.test";
const HTML = `<link href="/_next/static/css/a1.css"><script src="/_next/static/chunks/main-1.js"></script>
<script>self.__next_f.push([1,"5:I[1,[\\"812\\",\\"static/chunks/812-ab.js\\"],\\"OfflineApp\\"]"])</script>`;
const CSS = `@font-face{src:url(/_next/static/media/lex.woff2) format("woff2"),url(/_next/static/media/lex.woff) format("woff")}@font-face{src:url(../media/kat.woff2)}@font-face{src:url(../media/opendyslexic.woff2)}`;

type Handler = (event: Record<string, unknown>) => void;
interface FakeRequest {
  method: string;
  url: string;
  mode: string;
  destination: string;
  headers: Headers;
}

const pathOf = (key: string | { url: string }) => (typeof key === "string" ? key : new URL(key.url).pathname);
class FakeCache {
  readonly kept = new Map<string, Response>();
  match = async (key: string | { url: string }) => this.kept.get(pathOf(key))?.clone();
  keys = async () => [...this.kept.keys()].map((where) => ({ url: ORIGIN + where }));
  put = async (key: string, reply: Response) => void this.kept.set(key, reply);
}

function browser(build: string, stores: Map<string, FakeCache>, network: (path: string, init?: RequestInit) => Promise<Response>, saved: unknown[] = []) {
  const handlers = new Map<string, Handler>();
  const caches = {
    open: async (name: string) => stores.get(name) ?? stores.set(name, new FakeCache()).get(name)!,
    delete: async (name: string) => stores.delete(name),
    keys: async () => [...stores.keys()],
    match: async (key: string, { cacheName }: { cacheName: string }) => stores.get(cacheName)?.match(key),
  };
  const ask = <T,>(value: T) => {
    const request: { result: T; onsuccess?: () => void } = { result: value };
    queueMicrotask(() => request.onsuccess?.());
    return request;
  };
  const db = { close() {}, transaction: () => ({ objectStore: (name: string) => ({ get: () => ask("me"), getAll: () => ask(name === "topics" ? saved : []) }) }) };
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (name: string, handler: Handler) => void handlers.set(name, handler),
    skipWaiting: vi.fn(async () => {}),
    clients: { claim: vi.fn(async () => {}) },
  };
  const fetched = vi.fn(async (target: string | FakeRequest, init?: RequestInit) => network(typeof target === "string" ? target : new URL(target.url).pathname, init));
  // Timers are looked up when used, so a test's pretend clock is the one the worker sees.
  const later = (work: () => void, ms: number) => setTimeout(work, ms);
  vm.runInNewContext(SOURCE, { self, caches, indexedDB: { open: () => ask(db) }, fetch: fetched, Response, URL, setTimeout: later, MINDSPARK_BUILD: build, Date });
  const fire = async (name: string) => {
    let work: Promise<unknown> = Promise.resolve();
    handlers.get(name)!({ waitUntil: (promise: Promise<unknown>) => (work = promise) });
    await work;
  };
  const say = async (data: unknown) => {
    const said: unknown[] = [];
    let work: Promise<unknown> = Promise.resolve();
    handlers.get("message")!({ data, ports: [{ postMessage: (answer: unknown) => said.push(answer) }], waitUntil: (promise: Promise<unknown>) => (work = promise) });
    await work;
    return said;
  };
  /** The worker's answer, or undefined when it left the request alone. */
  const open = (where: string, extra: Partial<FakeRequest> = {}): Promise<Response> | undefined => {
    let answer: Promise<Response> | undefined;
    const request: FakeRequest = { method: "GET", url: new URL(where, ORIGIN).href, mode: "navigate", destination: "document", headers: new Headers(), ...extra };
    handlers.get("fetch")!({ request, respondWith: (reply: Promise<Response>) => (answer = Promise.resolve(reply)) });
    return answer;
  };
  return { fire, open, say, fetched, self };
}

const site = async (where: string): Promise<Response> => new Response(where === "/offline" ? HTML : where.endsWith(".css") ? CSS : `file ${where}`);
const down = async (): Promise<Response> => {
  throw new TypeError("Failed to fetch");
};
const text = async (reply: Promise<Response> | undefined) => (await reply)?.text();

const KEEP = { type: "keep", dyslexic: false };

describe("keeping the offline page", () => {
  it("keeps the page, without cookies, and every file it names: in tags, in its data and in style sheets", async () => {
    const stores = new Map<string, FakeCache>();
    const worker = browser("one", stores, site);
    expect(await worker.say(KEEP)).toEqual(["kept"]);
    expect([...stores.get("ms-shell-one")!.kept.keys()].sort()).toEqual([
      "/_next/static/chunks/812-ab.js",
      "/_next/static/chunks/main-1.js",
      "/_next/static/css/a1.css",
      "/_next/static/media/kat.woff2",
      "/_next/static/media/lex.woff2",
      "/offline",
    ]);
    for (const [, init] of worker.fetched.mock.calls) expect(init?.credentials).toBe("omit");
  });

  it("fetches nothing by itself while nothing is kept, even in place of the first worker of all", async () => {
    const stores = new Map([["mindspark-v2", new FakeCache()]]);
    const worker = browser("one", stores, site);
    await worker.fire("install");
    await worker.fire("activate");
    expect(worker.fetched).not.toHaveBeenCalled();
    expect(worker.self.skipWaiting).toHaveBeenCalled();
    expect([...stores.keys()]).toEqual([]);
    // A page opened meanwhile leaves no empty cache behind.
    await worker.open("/_next/static/chunks/main-1.js", { mode: "no-cors", destination: "script" });
    expect([...stores.keys()]).toEqual([]);
  });

  it("says whether there was no room or no connection, and keeps nothing of either", async () => {
    const stores = new Map<string, FakeCache>();
    expect(await browser("one", stores, down).say(KEEP)).toEqual(["failed"]);
    expect([...stores.keys()]).toEqual([]);
    const small = new FakeCache();
    small.put = async () => {
      throw new DOMException("no room", "QuotaExceededError");
    };
    const full = new Map<string, FakeCache>();
    full.delete = () => true; // the small one stays the one opened
    full.set("ms-shell-one", small);
    expect(await browser("one", full, site).say(KEEP)).toEqual(["full"]);
  });

  it("brings the reading font only for a student who has it on, and again with every build after that", async () => {
    const stores = new Map<string, FakeCache>();
    const fonts = (name: string) => [...stores.get(name)!.kept.keys()].filter((where) => where.endsWith(".woff2")).sort();
    const worker = browser("one", stores, site);
    expect(await worker.say(KEEP)).toEqual(["kept"]);
    expect(fonts("ms-shell-one")).toEqual(["/_next/static/media/kat.woff2", "/_next/static/media/lex.woff2"]);
    expect(await worker.say({ ...KEEP, dyslexic: true })).toEqual(["kept"]);
    expect(fonts("ms-shell-one")).toHaveLength(3);
    await browser("two", stores, site).fire("install");
    expect(fonts("ms-shell-two")).toHaveLength(3);
    expect(await browser("two", new Map([["ms-shell-two", stores.get("ms-shell-one")!]]), down).say(KEEP)).toEqual(["kept"]);
  });

  it("leaves out the alphabets and maths styles nothing saved is written in", async () => {
    const face = (file: string, range = "") => `@font-face{font-family:X;src:url(/_next/static/media/${file}.woff2) format("woff2"),url(/_next/static/media/${file}.woff) format("woff")${range && `;unicode-range:${range}`}}`;
    const css = [
      face("lexend-latin", "u+00??,u+0131,u+2000-206f"),
      face("lexend-latin-short", "u+??"),
      face("atkinson-latin", "U+0000-00FF,U+0131"),
      face("lexend-latin-ext", "u+0100-02ba,u+1e00-1e9f,u+20a0-20ab"),
      face("lexend-vietnamese", "u+0102-0103,u+1ea0-1ef9,u+20ab"),
      face("patrick-hand-latin"),
      face("KaTeX_Main-Regular"),
      face("KaTeX_Fraktur-Bold"),
      face("KaTeX_SansSerif-Italic"),
    ].join("");
    const stores = new Map<string, FakeCache>();
    await browser("one", stores, async (where) => (where.endsWith(".css") ? new Response(css) : site(where))).say(KEEP);
    const fonts = [...stores.get("ms-shell-one")!.kept.keys()].filter((where) => where.includes("/media/")).map((where) => where.split("/").pop());
    expect(fonts.sort()).toEqual(["KaTeX_Main-Regular.woff2", "atkinson-latin.woff2", "lexend-latin-short.woff2", "lexend-latin.woff2"]);
  });

  it("changes nothing when the new build cannot be fetched whole", async () => {
    const old = new FakeCache();
    await old.put("/offline", new Response(HTML));
    const stores = new Map([["ms-shell-one", old]]);
    const worker = browser("two", stores, async (where) => (where.includes("812") ? new Response("", { status: 404 }) : site(where)));
    await expect(worker.fire("install")).rejects.toThrow("812");
    expect([...stores]).toEqual([["ms-shell-one", old]]);
    expect(worker.self.skipWaiting).not.toHaveBeenCalled();
  });

  it("removes earlier builds and the first worker's pages when it takes over, and nothing else", async () => {
    const stores = new Map(["ms-shell-one", "ms-shell-two", "ms-pictures", "mindspark-v1", "mindspark-v2", "somebody-else"].map((name) => [name, new FakeCache()]));
    await browser("two", stores, site).fire("activate");
    expect([...stores.keys()]).toEqual(["ms-shell-two", "ms-pictures", "somebody-else"]);
  });
});

describe("answering", () => {
  const mine = { owner: "me", subject: { slug: "maths" }, topic: { slug: "sets" } };
  const theirs = { owner: "them", subject: { slug: "maths" }, topic: { slug: "graphs" } };
  let stores: Map<string, FakeCache>;
  beforeEach(async () => {
    stores = new Map();
    await browser("one", stores, site).say(KEEP);
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());
  const never = () => new Promise<Response>(() => {});

  it("prefers the network and keeps no copy of what it brought", async () => {
    const before = [...stores.get("ms-shell-one")!.kept.keys()];
    const worker = browser("one", stores, async () => new Response("Tolu's own page"));
    expect(await text(worker.open("/home"))).toBe("Tolu's own page");
    expect([...stores.keys()]).toEqual(["ms-shell-one"]);
    expect([...stores.get("ms-shell-one")!.kept.keys()]).toEqual(before);
  });

  it("shows the offline page when the server cannot be reached, or a proxy says so", async () => {
    expect(await text(browser("one", stores, down).open("/learn/maths/sets/union"))).toBe(HTML);
    expect(await text(browser("one", stores, async () => new Response("bad gateway", { status: 502 })).open("/home"))).toBe(HTML);
    expect(await text(browser("one", stores, async () => new Response("not found", { status: 404 })).open("/nowhere"))).toBe("not found");
  });

  it("gives up waiting after six seconds, for a topic this student saved and no other", async () => {
    const worker = browser("one", stores, never, [mine, theirs]);
    const seen: string[] = [];
    for (const where of ["/learn/maths/sets/union", "/practice/maths/sets", "/learn/maths/graphs/lines", "/home"]) void worker.open(where)!.then(() => seen.push(where));
    await vi.advanceTimersByTimeAsync(5_900);
    expect(seen).toEqual([]);
    await vi.advanceTimersByTimeAsync(200);
    expect(seen.sort()).toEqual(["/learn/maths/sets/union", "/practice/maths/sets"]);
  });

  it("does the same when moving inside the app, and then does not wait twice", async () => {
    const worker = browser("one", stores, never, [mine]);
    const inside = { mode: "cors", destination: "", headers: new Headers({ rsc: "1" }) };
    const moving = worker.open("/learn/maths/sets/union?_rsc=1", inside);
    await vi.advanceTimersByTimeAsync(6_100);
    expect((await moving)?.type).toBe("error");
    const page = text(worker.open("/learn/maths/sets/union"));
    await vi.advanceTimersByTimeAsync(50);
    expect(await page).toBe(HTML);
    expect(worker.open("/learn/maths/sets/union?_rsc=1", { ...inside, headers: new Headers({ rsc: "1", "next-router-prefetch": "1" }) })).toBeUndefined();
  });

  it("serves kept files and pictures, and asks the network for the rest", async () => {
    stores.set("ms-pictures", new FakeCache());
    await stores.get("ms-pictures")!.put("/figures/a.svg", new Response("kept picture"));
    const worker = browser("one", stores, down);
    const picture = { mode: "no-cors", destination: "image" };
    expect(await text(worker.open("/_next/static/chunks/main-1.js", { mode: "no-cors", destination: "script" }))).toBe("file /_next/static/chunks/main-1.js");
    expect(await text(worker.open("/figures/a.svg", picture))).toBe("kept picture");
    await expect(worker.open("/figures/b.svg", picture)).rejects.toThrow();
  });

  it("leaves everything else alone", () => {
    const worker = browser("one", stores, down);
    const plain = { mode: "cors", destination: "" };
    expect(worker.open("/api/v1/offline/packs?subject=maths", plain)).toBeUndefined();
    expect(worker.open("/api/v1/arena/rooms/ABC234/stream", plain)).toBeUndefined();
    expect(worker.open("/api/v1/profile/export")).toBeUndefined(); // even opened as a page
    expect(worker.open("/learn/maths/sets/union", { method: "POST" })).toBeUndefined();
    expect(worker.open("/manifest.webmanifest", plain)).toBeUndefined();
    expect(worker.open("https://elsewhere.example/learn/maths/sets")).toBeUndefined();
  });
});
