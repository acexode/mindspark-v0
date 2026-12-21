// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { LOCKOUT_POLICY } from "@/lib/domain/auth/lockout";
import { STORE_MODES, useStoreMode } from "@/tests/helpers/store-modes";
import { maybeSweepAuthRecords, resetSweepClock, sweepAuthRecords, SWEEP_EVERY_MS } from "./cleanup";
import { lockedOut, recordFailedSignIn } from "./lockout-store";

vi.mock("server-only", () => ({}));

const MIN = 60_000;
const NOW = Date.UTC(2027, 0, 10, 12);
const unique = (prefix: string) => `${prefix}${Math.random().toString(36).slice(2, 10)}`;

/** Three lockout entries: one spent (window over), one spent (lock over), one still locked. */
async function seedLockouts() {
  const spentWindow = unique("username:a.");
  const spentLock = unique("username:b.");
  const live = unique("username:c.");
  await recordFailedSignIn(spentWindow, NOW - LOCKOUT_POLICY.windowMs - MIN);
  for (let i = 0; i < LOCKOUT_POLICY.maxFailures; i++) await recordFailedSignIn(spentLock, NOW - 30 * MIN + i);
  for (let i = 0; i < LOCKOUT_POLICY.maxFailures; i++) await recordFailedSignIn(live, NOW - MIN + i);
  return { spentWindow, spentLock, live };
}

describe.each(STORE_MODES)("sweeping old sign-in records (%s)", (mode) => {
  useStoreMode(mode);

  it("deletes spent lockouts and keeps live ones", async () => {
    const { live } = await seedLockouts();
    const counts = await sweepAuthRecords(NOW);
    expect(counts.lockouts).toBeGreaterThanOrEqual(2);
    expect(await lockedOut(live, NOW)).toBe(true);
    expect((await sweepAuthRecords(NOW)).lockouts).toBe(0);
  });

  it("sweeps at most once an hour per process, and never throws", async () => {
    resetSweepClock();
    await maybeSweepAuthRecords(NOW);
    await seedLockouts();
    await maybeSweepAuthRecords(NOW + MIN); // too soon: nothing removed
    expect((await sweepAuthRecords(NOW)).lockouts).toBe(2);
    await seedLockouts();
    await maybeSweepAuthRecords(NOW + SWEEP_EVERY_MS + MIN);
    expect((await sweepAuthRecords(NOW)).lockouts).toBe(0);
  });
});

describe("sweeping old sign-in records (db tables)", () => {
  useStoreMode("db");

  it("deletes expired sessions and verifications and stale rate-limit rows, and nothing current", async () => {
    const { getDb } = await import("@/lib/server/db/client");
    const { authRateLimits, authSessions, authUsers, authVerifications } = await import("@/lib/server/db/schema");
    const { inArray } = await import("drizzle-orm");
    const db = await getDb();
    const userId = unique("user-");
    await db.insert(authUsers).values({ id: userId, name: "Ada", email: `${userId}@example.com`, profileId: unique("profile-") });
    const session = (id: string, expiresAt: number) => ({ id, token: unique("token-"), userId, expiresAt: new Date(expiresAt) });
    await db.insert(authSessions).values([session("s-old", NOW - MIN), session("s-live", NOW + 29 * 24 * 60 * MIN)]);
    const verification = (id: string, expiresAt: number) => ({ id, identifier: "x", value: "y", expiresAt: new Date(expiresAt) });
    await db.insert(authVerifications).values([verification("v-old", NOW - MIN), verification("v-live", NOW + 10 * MIN)]);
    await db.insert(authRateLimits).values([
      { id: "r-old", key: "203.0.113.1|/sign-in/username", count: 3, lastRequest: NOW - 2 * 60 * MIN },
      { id: "r-live", key: "203.0.113.2|/sign-in/username", count: 3, lastRequest: NOW - MIN },
    ]);

    const counts = await sweepAuthRecords(NOW);
    expect(counts).toMatchObject({ sessions: 1, verifications: 1, rateLimits: 1 });
    const ids = async (table: typeof authSessions | typeof authVerifications | typeof authRateLimits, wanted: string[]) =>
      (await db.select({ id: table.id }).from(table).where(inArray(table.id, wanted))).map((row) => row.id);
    expect(await ids(authSessions, ["s-old", "s-live"])).toEqual(["s-live"]);
    expect(await ids(authVerifications, ["v-old", "v-live"])).toEqual(["v-live"]);
    expect(await ids(authRateLimits, ["r-old", "r-live"])).toEqual(["r-live"]);
  });
});
