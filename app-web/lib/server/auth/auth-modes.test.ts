// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearTestCookies, optionsOf, testCookies, testRequest } from "@/tests/helpers/cookie-jar";
import { legacyHash } from "@/tests/helpers/legacy-hash";
import { newProfileId, STORE_MODES, useStoreMode } from "@/tests/helpers/store-modes";
import * as auth from "./index";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => {
  const jar = await import("@/tests/helpers/cookie-jar");
  return { cookies: async () => jar.testCookies, headers: async () => jar.testHeaders };
});

const GUEST_COOKIE = "mindspark-session";
let browser = 0;

/** A fresh browser on its own address, so one test's attempts never count against another's. */
function newBrowser(): void {
  clearTestCookies();
  browser += 1;
  testRequest.headers.set("x-forwarded-for", `203.0.113.${browser}`);
  testRequest.headers.set("origin", "http://localhost:3041");
  testRequest.headers.delete("sec-fetch-site");
}

const unique = (prefix: string) => `${prefix}${Math.random().toString(36).slice(2, 8)}`;

async function makeAccount(kind: "username" | "email", password = "chalk and cheese") {
  const identifier = kind === "username" ? unique("ada.") : `${unique("ada")}@example.com`;
  const profileId = newProfileId();
  expect(await auth.signUp({ kind, identifier, name: "Ada", password, profileId })).toEqual({ ok: true });
  return { identifier, profileId, password };
}

/** Puts an account with an old-format (`salt:hash`) password straight into storage, and reads its hash back. */
async function legacyAccount(mode: "file" | "db", username: string, password: string, profileId: string) {
  const account = { profileId, name: "Tunde", username, passwordHash: legacyHash(password), createdAt: "2026-12-01T08:00:00.000Z" };
  if (mode === "file") {
    const { createFileAccountRepo } = await import("@/lib/server/accounts/account-repo");
    const { fileDataDir } = await import("@/lib/server/db/config");
    expect(await createFileAccountRepo(fileDataDir).insert(account)).toBe(true);
    return async () => (await createFileAccountRepo(fileDataDir).findByProfileId(profileId))?.passwordHash ?? "";
  }
  const { getDb } = await import("@/lib/server/db/client");
  const { importLocalAccount } = await import("./import-accounts");
  const { authAccounts, authUsers } = await import("@/lib/server/db/schema");
  const { eq } = await import("drizzle-orm");
  expect(await importLocalAccount(await getDb(), account)).toBe(true);
  return async () => {
    const [row] = await (await getDb())
      .select({ password: authAccounts.password })
      .from(authAccounts)
      .innerJoin(authUsers, eq(authUsers.id, authAccounts.userId))
      .where(eq(authUsers.profileId, profileId));
    return row?.password ?? "";
  };
}

/** The same contract for local accounts (file) and Better Auth (db). */
describe.each(STORE_MODES)("sign-in (%s)", (mode) => {
  useStoreMode(mode);
  beforeEach(newBrowser);

  it("a username account signs up, is signed in to its profile, signs out, and signs back in", async () => {
    const { identifier, profileId, password } = await makeAccount("username");
    expect(await auth.currentProfileId()).toBe(profileId);
    expect(await auth.currentAccount()).toMatchObject({ profileId, name: "Ada", kind: "username", signInName: identifier });

    await auth.signOut();
    expect(await auth.currentAccount()).toBeNull();
    expect(await auth.currentProfileId()).toBeNull();

    expect(await auth.signIn(identifier.toUpperCase(), password)).toEqual({ ok: true, profileId });
    expect(await auth.currentProfileId()).toBe(profileId);
  });

  it("an email account does the same, and the email is case-blind", async () => {
    const { identifier, profileId, password } = await makeAccount("email");
    await auth.signOut();
    expect(await auth.signIn(`  ${identifier.toUpperCase()} `, password)).toEqual({ ok: true, profileId });
    expect(await auth.currentAccount()).toMatchObject({ kind: "email", signInName: identifier });
    expect(await auth.accountForProfile(profileId)).toMatchObject({ signInName: identifier });
  });

  it("refuses a username or email that is taken", async () => {
    const taken = await makeAccount("username");
    newBrowser();
    expect(await auth.isTaken("username", taken.identifier)).toBe(true);
    expect(await auth.signUp({ kind: "username", identifier: taken.identifier, name: "Other", password: "another one", profileId: newProfileId() })).toEqual({
      ok: false,
      reason: "taken",
    });
    const email = await makeAccount("email");
    newBrowser();
    expect(await auth.signUp({ kind: "email", identifier: email.identifier, name: "Other", password: "another one", profileId: newProfileId() })).toEqual({
      ok: false,
      reason: "taken",
    });
  });

  it("gives the same answer for a wrong password and for a name nobody has", async () => {
    const { identifier } = await makeAccount("username");
    await auth.signOut();
    expect(await auth.signIn(identifier, "wrong password")).toEqual({ ok: false, reason: "mismatch" });
    expect(await auth.signIn(unique("nobody."), "wrong password")).toEqual({ ok: false, reason: "mismatch" });
    expect(await auth.signIn(`${unique("nobody")}@example.com`, "wrong password")).toEqual({ ok: false, reason: "mismatch" });
    expect(await auth.currentAccount()).toBeNull();
  });

  it("locks a name after five wrong passwords, even against the right one, and leaves other names alone", async () => {
    const { identifier, password } = await makeAccount("username");
    const other = await makeAccount("username");
    await auth.signOut();
    for (let i = 0; i < 4; i++) expect(await auth.signIn(identifier, `wrong ${i}`)).toEqual({ ok: false, reason: "mismatch" });
    expect(await auth.signIn(identifier, "wrong 5")).toEqual({ ok: false, reason: "locked" });
    expect(await auth.signIn(identifier, password)).toEqual({ ok: false, reason: "locked" });
    expect(await auth.signIn(other.identifier, other.password)).toMatchObject({ ok: true });
  });

  it("a guest keeps its own profile, and copying an account's profile id into the guest cookie opens nothing", async () => {
    const guest = await auth.ensureProfileId();
    expect(await auth.currentProfileId()).toBe(guest);
    expect(await auth.guestProfileId()).toBe(guest);

    newBrowser();
    const { profileId } = await makeAccount("username");
    newBrowser();
    testCookies.set(GUEST_COOKIE, profileId);
    // File mode has no sessions apart from this cookie (local development only); database mode is the boundary.
    expect(await auth.currentProfileId()).toBe(mode === "db" ? null : profileId);
    expect(await auth.guestProfileId()).toBeNull();
  });

  it("re-hashes an old-format password at today's cost on a good sign-in, and only then", async () => {
    const { needsRehash, SCRYPT_PARAMS } = await import("./password");
    const profileId = newProfileId();
    const username = unique("old.");
    const storedHash = await legacyAccount(mode, username, "kept password", profileId);
    const before = await storedHash();

    expect(await auth.signIn(username, "wrong password")).toEqual({ ok: false, reason: "mismatch" });
    expect(await storedHash()).toBe(before);

    expect(await auth.signIn(username, "kept password")).toEqual({ ok: true, profileId });
    const after = await storedHash();
    expect(after.startsWith(`scrypt:${SCRYPT_PARAMS.N}:${SCRYPT_PARAMS.r}:${SCRYPT_PARAMS.p}:`)).toBe(true);
    expect(needsRehash(after)).toBe(false);

    await auth.signOut();
    expect(await auth.signIn(username, "kept password")).toEqual({ ok: true, profileId });
    expect(await storedHash()).toBe(after); // nothing more to do
  });

  it("slows one address trying one name over and over, without touching other names or addresses", async () => {
    const { identifier, password } = await makeAccount("username");
    const other = await makeAccount("username");
    const { SIGN_IN_PER_NAME } = await import("@/lib/domain/auth/rate-limit");
    // Sign-up does not count; every sign-in does, right password or not.
    for (let i = 0; i < SIGN_IN_PER_NAME.max; i++) expect(await auth.signIn(identifier, password)).toMatchObject({ ok: true });
    expect(await auth.signIn(identifier, password)).toEqual({ ok: false, reason: "rate-limited" });
    expect(await auth.signIn(other.identifier, other.password)).toMatchObject({ ok: true });
    newBrowser();
    expect(await auth.signIn(identifier, password)).toMatchObject({ ok: true });
  }, 60_000);

  it("sets session cookies that scripts cannot read and other sites cannot send", async () => {
    await makeAccount("username");
    const names = testCookies.getAll().map((c) => c.name);
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) expect(optionsOf(name)).toMatchObject({ httpOnly: true, sameSite: "lax" });
  });
});

describe("Better Auth specifics (db)", () => {
  useStoreMode("db");
  beforeEach(newBrowser);

  it("keeps sessions in the database and deletes the row on sign-out", async () => {
    const { getDb } = await import("@/lib/server/db/client");
    const { authSessions } = await import("@/lib/server/db/schema");
    const { profileId } = await makeAccount("username");
    const db = await getDb();
    const before = await db.select().from(authSessions);
    expect(before.length).toBeGreaterThan(0);
    expect(testCookies.get(GUEST_COOKIE)).toBeUndefined();
    expect(await auth.currentProfileId()).toBe(profileId);
    await auth.signOut();
    expect((await db.select().from(authSessions)).length).toBe(before.length - 1);
  });

  it("lets a class of 60 sign in from one school address within a minute, but still caps the address", async () => {
    const { getDb } = await import("@/lib/server/db/client");
    const { importLocalAccount } = await import("./import-accounts");
    const { hashPassword } = await import("./password");
    const { RATE_LIMITS } = await import("./better-auth");
    const passwordHash = await hashPassword("class password"); // one hash for all, so setting up is quick
    const usernames = Array.from({ length: 60 }, (_, i) => unique(`pupil${i}.`));
    const db = await getDb();
    for (const username of usernames) {
      const account = { profileId: newProfileId(), name: "Pupil", username, passwordHash, createdAt: "2026-12-01T08:00:00.000Z" };
      expect(await importLocalAccount(db, account)).toBe(true);
    }

    const started = Date.now();
    for (const username of usernames) {
      clearTestCookies(); // each pupil on their own laptop, all behind the same address
      expect(await auth.signIn(username, "class password")).toMatchObject({ ok: true });
    }
    expect(Date.now() - started).toBeLessThan(60_000);

    // The ceiling still holds for that address, whatever names are tried.
    for (let i = usernames.length; i < RATE_LIMITS.signIn.max; i++) {
      expect(await auth.signIn(unique("guess."), "wrong password")).toEqual({ ok: false, reason: "mismatch" });
    }
    expect(await auth.signIn(unique("guess."), "wrong password")).toEqual({ ok: false, reason: "rate-limited" });
    newBrowser(); // another address is not affected
    expect(await auth.signIn(unique("guess."), "wrong password")).toEqual({ ok: false, reason: "mismatch" });
  }, 240_000);

  it("refuses a request whose Origin is another site", async () => {
    const { identifier, password } = await makeAccount("username");
    await auth.signOut();
    testCookies.set("some-cookie", "1"); // a browser with cookies, so the origin check always runs
    testRequest.headers.set("sec-fetch-site", "same-origin");
    expect(await auth.signIn(identifier, password)).toMatchObject({ ok: true }); // our own page is let through
    await auth.signOut();
    testCookies.set("some-cookie", "1");
    testRequest.headers.set("sec-fetch-site", "cross-site");
    testRequest.headers.set("origin", "https://evil.example");
    expect(await auth.signIn(identifier, password)).toEqual({ ok: false, reason: "refused" });
    expect(await auth.currentAccount()).toBeNull();
  });

  it("does not let a username account in through its placeholder email", async () => {
    const { profileId } = await makeAccount("username");
    const { getDb } = await import("@/lib/server/db/client");
    const { authUsers } = await import("@/lib/server/db/schema");
    const { eq } = await import("drizzle-orm");
    const [row] = await (await getDb()).select().from(authUsers).where(eq(authUsers.profileId, profileId));
    await auth.signOut();
    expect(row?.email).toMatch(/@no-email\.mindspark\.invalid$/);
    expect(await auth.signIn(row?.email ?? "", "chalk and cheese")).toEqual({ ok: false, reason: "mismatch" });
  });

  it("logs in an account imported from the local accounts file with its old password", async () => {
    const { getDb } = await import("@/lib/server/db/client");
    const { importLocalAccount } = await import("./import-accounts");
    const { hashPassword } = await import("./password");
    const profileId = newProfileId();
    const username = unique("old.");
    const account = { profileId, name: "Tunde", username, passwordHash: await hashPassword("kept password"), createdAt: "2026-12-01T08:00:00.000Z" };
    expect(await importLocalAccount(await getDb(), account)).toBe(true);
    expect(await importLocalAccount(await getDb(), account)).toBe(false);
    expect(await auth.signIn(username, "kept password")).toEqual({ ok: true, profileId });
  });
});
