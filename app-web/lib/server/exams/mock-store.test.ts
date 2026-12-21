// @vitest-environment node
import { describe, expect, it } from "vitest";
import { newProfileId, STORE_MODES, useStoreMode } from "@/tests/helpers/store-modes";
import { KEEP_MOCKS } from "./mock-repo";
import { createMockStore, GRACE_MS, type MockSessionOf } from "./mock-store";

type Session = MockSessionOf<"full" | "subject">;

const session = (id: string, deadline: string, extra: Partial<Session> = {}): Session => ({
  id,
  kind: "full",
  sections: [{ subjectId: "sec.mathematics", questionIds: ["q1", "q2"] }],
  startedAt: "2026-01-01T00:00:00.000Z",
  deadline,
  answers: {},
  flagged: [],
  shortfall: [],
  ...extra,
});

describe.each(STORE_MODES)("mock store (%s)", (mode) => {
  useStoreMode(mode);
  const utme = createMockStore<Session>("utme-mocks");
  const ssce = createMockStore<Session>("ssce-mocks");

  it("saves, reads back and updates a session, newest saved first", async () => {
    const profile = newProfileId();
    await utme.saveMock(profile, session("a", "2026-01-01T02:00:00.000Z"));
    await utme.saveMock(profile, session("b", "2026-01-01T02:00:00.000Z"));
    expect((await utme.listMocks(profile)).map((s) => s.id)).toEqual(["b", "a"]);

    await utme.saveMock(profile, session("a", "2026-01-01T02:00:00.000Z", { answers: { q1: "opt-2" } }));
    expect((await utme.listMocks(profile)).map((s) => s.id)).toEqual(["a", "b"]);
    expect((await utme.getMock(profile, "a"))?.answers).toEqual({ q1: "opt-2" });
    expect(await utme.getMock(profile, "missing")).toBeNull();
  });

  it("updates a session in place: changing the oldest of a full store keeps all of them, in the same order", async () => {
    const profile = newProfileId();
    for (let i = 0; i < KEEP_MOCKS; i++) await utme.saveMock(profile, session(`m${i}`, "2026-01-01T02:00:00.000Z"));
    const before = (await utme.listMocks(profile)).map((s) => s.id);
    expect(before).toHaveLength(KEEP_MOCKS);
    const oldest = before[before.length - 1];
    expect(await utme.updateMock(profile, session(oldest, "2026-01-01T02:00:00.000Z", { submittedAt: "2026-01-01T01:30:00.000Z", answers: { q1: "b" } }))).toBe(true);
    const after = await utme.listMocks(profile);
    expect(after.map((s) => s.id)).toEqual(before);
    expect(after[after.length - 1]).toMatchObject({ answers: { q1: "b" }, submittedAt: "2026-01-01T01:30:00.000Z" });
    expect(await utme.updateMock(profile, session("gone", "2026-01-01T02:00:00.000Z"))).toBe(false);
    expect(await utme.getMock(profile, "gone")).toBeNull();
  });

  it("finds the one active session: unsubmitted and inside its time plus grace", async () => {
    const profile = newProfileId();
    const now = Date.parse("2026-01-01T01:00:00.000Z");
    await utme.saveMock(profile, session("done", "2026-01-01T02:00:00.000Z", { submittedAt: "2026-01-01T00:30:00.000Z" }));
    await utme.saveMock(profile, session("expired", new Date(now - GRACE_MS - 1).toISOString()));
    expect(await utme.activeMock(profile, now)).toBeNull();
    await utme.saveMock(profile, session("live", new Date(now - GRACE_MS + 1000).toISOString()));
    expect((await utme.activeMock(profile, now))?.id).toBe("live");
  });

  it("keeps only the most recent sessions, separates UTME from SSCE and profiles, and clears", async () => {
    const profile = newProfileId();
    for (let i = 0; i < KEEP_MOCKS + 3; i++) await utme.saveMock(profile, session(`m${i}`, "2026-01-01T02:00:00.000Z"));
    const kept = await utme.listMocks(profile);
    expect(kept).toHaveLength(KEEP_MOCKS);
    expect(kept[0]?.id).toBe(`m${KEEP_MOCKS + 2}`);
    expect(await utme.getMock(profile, "m0")).toBeNull();

    await ssce.saveMock(profile, session("s1", "2026-01-01T02:00:00.000Z"));
    expect(await ssce.listMocks(profile)).toHaveLength(1);
    expect(await utme.listMocks(newProfileId())).toEqual([]);

    await utme.clearMocksFor(profile);
    expect(await utme.listMocks(profile)).toEqual([]);
    expect(await ssce.listMocks(profile)).toHaveLength(1);
  });

  // Every change waits a moment between its read and its write, as a real request does (a slow disk, a network hop),
  // so unlocked changes would overlap and overwrite each other. Each adds one flag; none may go missing.
  const pause = () => new Promise((r) => setTimeout(r, 2));
  const addFlag = (n: number) => async (s: Session | null) => {
    await pause();
    return { result: n, write: s ? { ...s, flagged: [...s.flagged, `f${n}`] } : undefined };
  };

  it("updateMockWith: many changes at once to one session all land", async () => {
    const profile = newProfileId();
    await utme.saveMock(profile, session("busy", "2026-01-01T02:00:00.000Z"));
    const results = await Promise.all(Array.from({ length: 40 }, (_, n) => utme.updateMockWith(profile, "busy", addFlag(n))));
    expect(results).toEqual(Array.from({ length: 40 }, (_, n) => n));
    const flagged = (await utme.getMock(profile, "busy"))?.flagged ?? [];
    expect(flagged).toHaveLength(40);
    expect(new Set(flagged).size).toBe(40);
  });

  it("the same changes without it lose some (so the test above can tell)", async () => {
    const profile = newProfileId();
    await utme.saveMock(profile, session("racy", "2026-01-01T02:00:00.000Z"));
    await Promise.all(
      Array.from({ length: 20 }, async (_, n) => {
        const { write } = await addFlag(n)(await utme.getMock(profile, "racy"));
        if (write) await utme.updateMock(profile, write);
      }),
    );
    expect((await utme.getMock(profile, "racy"))?.flagged.length).toBeLessThan(20);
  });

  it("updateMockWith: a missing session is passed as null and nothing is written; a throw writes nothing", async () => {
    const profile = newProfileId();
    expect(await utme.updateMockWith(profile, "nope", (s) => ({ result: s === null }))).toBe(true);
    expect(await utme.getMock(profile, "nope")).toBeNull();

    await utme.saveMock(profile, session("kept", "2026-01-01T02:00:00.000Z"));
    await expect(
      utme.updateMockWith(profile, "kept", () => {
        throw new Error("marking failed");
      }),
    ).rejects.toThrow("marking failed");
    // The lock is released after a failure: the next change goes through.
    expect(await utme.updateMockWith(profile, "kept", (s) => ({ result: "ok", write: s ? { ...s, answers: { q1: "a" } } : undefined }))).toBe("ok");
    expect((await utme.getMock(profile, "kept"))?.answers).toEqual({ q1: "a" });
  });

  it.runIf(mode === "db")("updateMockWith takes the session's row lock (SELECT … FOR UPDATE) while it runs", async () => {
    const { getDb } = await import("@/lib/server/db/client");
    const { sql } = await import("drizzle-orm");
    const profile = newProfileId();
    await utme.saveMock(profile, session("locked", "2026-01-01T02:00:00.000Z"));
    const rowLocks = async () => {
      // Inside updateMockWith, getDb() is its transaction; FOR UPDATE takes RowShareLock on the table.
      const result = await (await getDb()).execute(sql`select count(*)::int as n from pg_locks l join pg_class c on c.oid = l.relation where c.relname = 'mock_sessions' and l.mode = 'RowShareLock'`);
      return Number((result as unknown as { rows: Array<{ n: number }> }).rows[0]?.n ?? 0);
    };
    expect(await rowLocks()).toBe(0);
    expect(await utme.updateMockWith(profile, "locked", async () => ({ result: await rowLocks() }))).toBeGreaterThan(0);
  });

  it("refuses a profile id that could escape its folder", async () => {
    await expect(utme.listMocks("../etc")).rejects.toThrow(/Invalid profile id/);
  });
});
