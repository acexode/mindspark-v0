/**
 * The checks behind `npm run db:smoke` (start it through that script: it decides the database and refuses production).
 * Runs the app's real code: sign-up, sign-out, sign-in, the profile store, the encrypted tutor-key store, and an SSCE
 * objective paper started, autosaved, changed from many connections at once and submitted. Then deletes every row it
 * made and checks none is left. Only next/headers is stood in for, as a browser on its own address.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { eq, like, sql } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => {
  const jar = await import("@/tests/helpers/cookie-jar");
  return { cookies: async () => jar.testCookies, headers: async () => jar.testHeaders };
});

const { testRequest } = await import("@/tests/helpers/cookie-jar");
const auth = await import("@/lib/server/auth");
const { closeDb, getDb } = await import("@/lib/server/db/client");
const { dbTarget, migrationsDir } = await import("@/lib/server/db/config");
const schema = await import("@/lib/server/db/schema");
const authSchema = await import("@/lib/server/db/auth-schema");
const { readProfile, writeProfile } = await import("@/lib/server/profile/store");
const { getTutorKey, setTutorKey } = await import("@/lib/server/profile/tutor-key-store");
const { getSsceMock, updateSsceMockWith } = await import("@/lib/server/ssce/mock-store");
const { saveSsceMockProgress, startSsceMock, submitSsceMock } = await import("@/features/ssce/server/mock-actions");
const { DEFAULT_STUDENT_PROFILE } = await import("@/lib/domain/student/types");

// A run of its own: a name, a password and a browser address (from the benchmarking range) nobody else uses.
const run = randomBytes(4).toString("hex");
const username = `smoke.${run}`;
const password = `smoke ${randomBytes(12).toString("base64url")}`;
const profileId = `smoke-${run}-${randomBytes(8).toString("hex")}`;
const ip = `198.18.${parseInt(run.slice(0, 2), 16)}.${parseInt(run.slice(2, 4), 16)}`;
const origin = process.env.MINDSPARK_PUBLIC_URL ? new URL(process.env.MINDSPARK_PUBLIC_URL).origin : "http://localhost:3000";
testRequest.headers.set("x-forwarded-for", ip);
testRequest.headers.set("origin", origin);
testRequest.headers.set("host", new URL(origin).host);
testRequest.headers.set("x-forwarded-proto", new URL(origin).protocol.replace(":", ""));
testRequest.headers.set("user-agent", "mindspark-db-smoke");

const SUBJECT = "sec.mathematics";
let mockId = "";

const step = (label: string) => console.log(`  ✓ ${label}`);

async function rowsLeft(): Promise<Record<string, number>> {
  const db = await getDb();
  const count = async (table: string, query: PromiseLike<Array<{ n: number }>>) => [table, Number((await query)[0]?.n ?? 0)] as const;
  const n = sql<number>`count(*)::int`;
  return Object.fromEntries(
    await Promise.all([
      count("profiles", db.select({ n }).from(schema.profiles).where(eq(schema.profiles.id, profileId))),
      count("mock_sessions", db.select({ n }).from(schema.mockSessions).where(eq(schema.mockSessions.profileId, profileId))),
      count("materials", db.select({ n }).from(schema.materials).where(eq(schema.materials.profileId, profileId))),
      count("tutor_keys", db.select({ n }).from(schema.tutorKeys).where(eq(schema.tutorKeys.profileId, profileId))),
      count("evidence_events", db.select({ n }).from(schema.evidenceEvents).where(eq(schema.evidenceEvents.profileId, profileId))),
      count("auth_users", db.select({ n }).from(authSchema.authUsers).where(eq(authSchema.authUsers.profileId, profileId))),
      count("auth_rate_limits", db.select({ n }).from(authSchema.authRateLimits).where(like(authSchema.authRateLimits.key, `%${ip}%`))),
      count("auth_lockouts", db.select({ n }).from(authSchema.authLockouts).where(like(authSchema.authLockouts.key, `%${username}%`))),
    ]),
  );
}

describe(`db:smoke (${dbTarget().driver})`, () => {
  afterAll(async () => {
    // Everything this run made, whatever step it reached. Sessions and sign-in records go with the user (cascade).
    const db = await getDb();
    await db.delete(schema.evidenceEvents).where(eq(schema.evidenceEvents.profileId, profileId));
    await db.delete(schema.mockSessions).where(eq(schema.mockSessions.profileId, profileId));
    await db.delete(schema.materials).where(eq(schema.materials.profileId, profileId));
    await db.delete(schema.tutorKeys).where(eq(schema.tutorKeys.profileId, profileId));
    await db.delete(schema.profiles).where(eq(schema.profiles.id, profileId));
    await db.delete(authSchema.authUsers).where(eq(authSchema.authUsers.profileId, profileId));
    await db.delete(authSchema.authRateLimits).where(like(authSchema.authRateLimits.key, `%${ip}%`));
    await db.delete(authSchema.authLockouts).where(like(authSchema.authLockouts.key, `%${username}%`));
    const left = await rowsLeft();
    await closeDb();
    const remaining = Object.entries(left).filter(([, n]) => n > 0);
    if (remaining.length > 0) throw new Error(`Rows left behind: ${remaining.map(([t, n]) => `${t} ${n}`).join(", ")}`);
    step("deleted everything it made (no rows left in any table)");
  });

  it("has every checked-in migration applied (applying them again changes nothing)", async () => {
    const journal = JSON.parse(readFileSync(path.join(migrationsDir(), "meta", "_journal.json"), "utf-8")) as { entries: unknown[] };
    const target = dbTarget();
    const applied = async () => {
      const result = await (await getDb()).execute(sql`select count(*)::int as n from drizzle.__drizzle_migrations`);
      return Number((result as unknown as { rows: Array<{ n: number }> }).rows[0]?.n ?? 0);
    };
    if (target.driver === "neon") {
      const before = await applied();
      const { migrate } = await import("drizzle-orm/neon-serverless/migrator");
      const { drizzle } = await import("drizzle-orm/neon-serverless");
      const { Pool } = await import("@neondatabase/serverless");
      const pool = new Pool({ connectionString: target.url });
      try {
        await migrate(drizzle(pool), { migrationsFolder: migrationsDir() });
      } finally {
        await pool.end();
      }
      const after = await applied();
      if (after > before) console.log(`  ! applied ${after - before} migration(s) that db:migrate had not; run it before each release`);
    }
    expect(await applied()).toBe(journal.entries.length);
    step(`migrations: all ${journal.entries.length} applied`);
  });

  it("signs up a username student, signs out and signs back in", async () => {
    expect(await auth.signUp({ kind: "username", identifier: username, name: "Smoke Test", password, profileId })).toEqual({ ok: true });
    expect((await auth.currentAccount())?.profileId).toBe(profileId);
    await auth.signOut();
    expect(await auth.currentAccount()).toBeNull();
    expect(await auth.signIn(username, password)).toMatchObject({ ok: true, profileId });
    expect((await auth.currentAccount())?.profileId).toBe(profileId);
    const db = await getDb();
    const [account] = await db
      .select({ password: authSchema.authAccounts.password })
      .from(authSchema.authAccounts)
      .innerJoin(authSchema.authUsers, eq(authSchema.authUsers.id, authSchema.authAccounts.userId))
      .where(eq(authSchema.authUsers.profileId, profileId));
    expect(account?.password).toMatch(/^scrypt:32768:8:3:/);
    step("sign-up, sign-out, sign-in (password stored as scrypt:32768:8:3)");
  });

  it("saves and reads back a profile", async () => {
    await writeProfile({ ...DEFAULT_STUDENT_PROFILE, preferredName: "Smoke", educationLevel: "secondary", classLevel: "SS3", onboarded: true, selectedSubjectIds: [SUBJECT] });
    expect(await readProfile()).toMatchObject({ preferredName: "Smoke", classLevel: "SS3" });
    step("profile saved and read");
  });

  it("saves and reads back a tutor key, sealed at rest", async () => {
    const key = `sk-smoke-${randomBytes(16).toString("hex")}`;
    expect(await setTutorKey(key)).toBe(true);
    expect(await getTutorKey()).toBe(key);
    const [row] = await (await getDb()).select({ key: schema.tutorKeys.key }).from(schema.tutorKeys).where(eq(schema.tutorKeys.profileId, profileId));
    expect(row?.key.startsWith("enc:v1:")).toBe(true);
    expect(row?.key).not.toContain(key);
    step("tutor key saved, read back, stored as enc:v1:");
  });

  it("starts an objective paper, autosaves, and keeps 20 changes made at once", async () => {
    const started = await startSsceMock(SUBJECT);
    expect(started).toMatchObject({ ok: true });
    if (!started.ok) return;
    mockId = started.id;
    const session = await getSsceMock(profileId, mockId);
    const questions = session?.sections[0]?.questionIds ?? [];
    expect(questions.length).toBeGreaterThan(1);
    expect(await saveSsceMockProgress(mockId, { [questions[0]!]: "a" }, [])).toEqual({ ok: true });

    // Each change flags one question; on Postgres the pool spreads them over several connections, so this checks the
    // row lock (SELECT … FOR UPDATE) across connections, as several app servers would meet it.
    const flags = questions.slice(0, 20);
    await Promise.all(
      flags.map((q) =>
        updateSsceMockWith(profileId, mockId, async (s) => {
          await new Promise((r) => setTimeout(r, 5));
          return { result: null, write: s ? { ...s, flagged: [...s.flagged, q] } : undefined };
        }),
      ),
    );
    expect(new Set((await getSsceMock(profileId, mockId))?.flagged)).toEqual(new Set(flags));
    step(`paper started (${questions.length} questions), autosaved, ${flags.length} concurrent changes all kept`);
  });

  it("submits the paper and marks it on the server", async () => {
    const session = await getSsceMock(profileId, mockId);
    const first = session?.sections[0]?.questionIds[0] ?? "";
    expect(await submitSsceMock(mockId, { [first]: "a" }, [])).toEqual({ ok: true });
    const marked = await getSsceMock(profileId, mockId);
    expect(marked?.submittedAt).toBeTruthy();
    expect(Object.keys(marked?.marks ?? {})).toHaveLength(session?.sections[0]?.questionIds.length ?? -1);
    expect((await readProfile())?.ssce?.mocks).toHaveLength(1);
    step("paper submitted and marked; the result is on the profile");
  });
});
