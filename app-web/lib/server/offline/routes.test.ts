// @vitest-environment node
import { gunzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { clearTestCookies, testCookies } from "@/tests/helpers/cookie-jar";
import { testDevice } from "@/tests/helpers/offline";
import { STORE_MODES, useStoreMode } from "@/tests/helpers/store-modes";
import type { OfflinePack, PackListing } from "@/lib/domain/offline/types";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => {
  const jar = await import("@/tests/helpers/cookie-jar");
  return { cookies: async () => jar.testCookies, headers: async () => jar.testHeaders };
});

const listing = await import("@/app/api/v1/offline/packs/route");
const packs = await import("@/app/api/v1/offline/packs/[topicId]/route");
const sync = await import("@/app/api/v1/offline/sync/route");
const { getSubjects, idSlug } = await import("@/lib/content/loader");
const { DEFAULT_STUDENT_PROFILE } = await import("@/lib/domain/student/types");
const auth = await import("@/lib/server/auth");
const { currentSessionId, readProfileById, writeProfile } = await import("@/lib/server/profile/store");
const { OFFLINE_LIMITS } = await import("./access");

vi.setConfig({ testTimeout: 60_000 });

const slug = idSlug(getSubjects("secondary").find((s) => s.classLevels.includes("SS2"))!.id);
const url = (path: string) => `http://localhost:3041/api/v1/offline/${path}`;
const list = (subject = slug) => listing.GET(new NextRequest(url(`packs?subject=${subject}`)));
const pack = (topicId: string, headers: Record<string, string> = {}) => packs.GET(new NextRequest(url(`packs/${topicId}`), { headers }), { params: Promise.resolve({ topicId }) });
const post = (body: unknown) => sync.POST(new NextRequest(url("sync"), { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }));

describe.each(STORE_MODES)("the offline routes (%s)", (mode) => {
  useStoreMode(mode);
  beforeEach(clearTestCookies);
  afterEach(() => void delete process.env.MINDSPARK_MODE);

  const guest = async () => {
    await writeProfile({ ...DEFAULT_STUDENT_PROFILE, preferredName: "Ada", classLevel: "SS2", onboarded: true });
    return (await currentSessionId())!;
  };

  it("serves a guest their topics, and the same version once", async () => {
    const id = await guest();
    const reply = await list();
    const { owner, packs: found } = (await reply.json()) as PackListing;
    expect(reply.headers.get("cache-control")).toContain("no-store");
    expect(found.length).toBeGreaterThan(0);
    const one = await pack(found[0]!.id);
    const text = await one.text();
    expect((JSON.parse(text) as OfflinePack).version).toBe(found[0]!.version);
    expect(one.headers.get("x-offline-owner")).toBe(owner);
    // A guest's profile id is the key to their work: it is in no reply.
    expect(owner).not.toContain(id);
    expect(text + JSON.stringify([...one.headers, owner])).not.toContain(id);

    const again = await pack(found[0]!.id, { "if-none-match": `W/${one.headers.get("etag")}` });
    expect(again.status).toBe(304);
    expect(await again.text()).toBe("");
  });

  it("compresses a topic for a browser that takes it", async () => {
    await guest();
    const { packs: found } = (await (await list()).json()) as PackListing;
    const plain = await pack(found[0]!.id, { "accept-encoding": "br, gzip;q=0" });
    expect(plain.headers.get("content-encoding")).toBeNull();
    const small = await pack(found[0]!.id, { "accept-encoding": "gzip, deflate, br" });
    expect(small.headers.get("content-encoding")).toBe("gzip");
    const bytes = Buffer.from(await small.arrayBuffer());
    const text = await plain.text();
    expect(gunzipSync(bytes).toString("utf-8")).toBe(text);
    expect(bytes.length).toBeLessThan(text.length / 2);
  });

  it("takes a device's answers and says when it will not", async () => {
    const id = await guest();
    const { owner, packs: found } = (await (await list()).json()) as PackListing;
    const topic = (await (await pack(found[0]!.id)).json()) as OfflinePack;
    const device = testDevice(owner);
    const events = device.stamp([{ k: "lesson", sub: topic.lessons[0]!.subtopicId }], new Date().toISOString());
    expect(await (await post(device.batch(events))).json()).toMatchObject({ upTo: 1, lessons: 1 });
    expect((await readProfileById(id))?.visitedSubtopicIds).toHaveProperty([topic.lessons[0]!.subtopicId]);
    expect((await post({ ...device.batch(events), owner: "someone-else" })).status).toBe(409);
    expect((await post("not json")).status).toBe(400);
    expect((await post(`"${"x".repeat(300_000)}"`)).status).toBe(413);
  });

  it("refuses nobody, an adult, and a copy of Mindspark that does not offer it", async () => {
    expect((await list()).status).toBe(401);
    expect((await pack("sec.x.y")).status).toBe(401);
    expect((await post({})).status).toBe(401);
    expect(testCookies.getAll()).toEqual([]); // asking makes nobody a guest

    await guest();
    expect((await list("no-such-subject")).status).toBe(404);
    expect((await pack("sec.no.such")).status).toBe(404);
    process.env.MINDSPARK_MODE = "hub";
    for (const reply of [await list(), await pack("sec.x.y"), await post({})]) {
      expect(reply.status).toBe(404);
      expect(await reply.json()).toEqual({ reason: "off" });
    }
    delete process.env.MINDSPARK_MODE;

    clearTestCookies();
    await auth.signUp({ kind: "email", identifier: `t-${mode}@example.com`, name: "Teacher", password: "a long password 1", profileId: crypto.randomUUID(), role: "teacher" });
    expect((await list()).status).toBe(403);
    expect((await post({})).status).toBe(403);
  });

  it("slows down a copier, not a student saving everything", async () => {
    await guest();
    const statuses: number[] = [];
    for (let i = 0; i <= OFFLINE_LIMITS.packs; i += 1) statuses.push((await pack("sec.no.such")).status);
    expect(statuses.filter((status) => status === 404)).toHaveLength(OFFLINE_LIMITS.packs);
    const last = await pack("sec.no.such");
    expect(last.status).toBe(429);
    expect(last.headers.get("retry-after")).toBeTruthy();
  });
});
