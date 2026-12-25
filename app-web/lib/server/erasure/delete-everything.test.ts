// @vitest-environment node
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_STUDENT_PROFILE } from "@/lib/domain/student/types";
import { join } from "@/lib/domain/arena-live/act";
import { roomCode } from "@/lib/domain/arena-live/names";
import { insertRoom } from "@/lib/server/arena-live/store";
import type { TeachBackAttempt } from "@/lib/domain/teach-back/types";
import { clearTestCookies, testCookies, testRequest } from "@/tests/helpers/cookie-jar";
import { newProfileId, STORE_MODES, useStoreMode } from "@/tests/helpers/store-modes";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => {
  const jar = await import("@/tests/helpers/cookie-jar");
  return { cookies: async () => jar.testCookies, headers: async () => jar.testHeaders };
});
// Real scrypt at the production cost for each sign-up and password check.
vi.setConfig({ testTimeout: 60_000 });

const auth = await import("@/lib/server/auth");
const { deleteEverything, eraseLearningData, ERASERS, storesHolding } = await import("./index");
const { appendEvidence } = await import("@/lib/server/evidence/store");
const { createMaterial } = await import("@/lib/server/materials/store");
const { writeProfileById } = await import("@/lib/server/profile/store");
const { setTutorKey } = await import("@/lib/server/profile/tutor-key-store");
const { saveMock } = await import("@/lib/server/utme/mock-store");
const { saveIgcsePaper } = await import("@/lib/server/igcse/paper-store");
const { saveSsceMock } = await import("@/lib/server/ssce/mock-store");
const { saveAttempt } = await import("@/lib/server/teach-back/attempts");
const { usageRepo } = await import("@/lib/server/ai/usage/store");
const { schoolsAvailable } = await import("@/lib/server/schools/available");
const { insertSchool, forSchool } = await import("@/lib/server/schools/repo");
const { linkGuardian } = await import("@/lib/server/adults/guardians");
const { createInvite } = await import("@/lib/server/schools/invites");
const { record } = await import("@/lib/server/schools/log");
const { createVivaSession } = await import("@/lib/server/viva/store");
const { createBoard } = await import("@/lib/server/board/store");
const { classRepo } = await import("@/lib/server/classes/store");
const { newClassCode } = await import("@/lib/domain/classes/code");

const SESSION = "mindspark-session";
const unique = () => Math.random().toString(36).slice(2, 8);
let browser = 0;

function newBrowser(): void {
  clearTestCookies();
  testRequest.headers.set("x-forwarded-for", `192.0.2.${++browser}`);
  testRequest.headers.set("origin", "http://localhost:3041");
}

const MOCK = { kind: "full", sections: [], startedAt: "2026-12-01T08:00:00.000Z", deadline: "2026-12-01T10:00:00.000Z", answers: {}, flagged: [], shortfall: [] };

/** A student with something in every store: an account, a profile, evidence, materials, mocks, Teach Me Back, a viva, a board, a live Arena room, a key. */
async function seedStudent(withAccount: boolean) {
  newBrowser();
  const profileId = newProfileId();
  const username = `del.${unique()}`;
  await writeProfileById(profileId, { ...DEFAULT_STUDENT_PROFILE, preferredName: "Zainab", xp: 120 });
  if (withAccount) {
    expect(await auth.signUp({ kind: "username", identifier: username, name: "Zainab", password: "harmattan mornings", profileId })).toEqual({ ok: true });
    expect(await auth.signIn(username, "wrong password here")).toMatchObject({ ok: false }); // a lockout row and a rate-limit row under the name
  } else {
    testCookies.set(SESSION, profileId);
  }
  await appendEvidence(profileId, [{ k: "lesson", at: "2026-12-01T08:00:00.000Z", sub: "sec.mathematics.algebra.linear-equations" }]);
  await createMaterial(profileId, { title: "My notes", source: "paste", text: "Photosynthesis ".repeat(20), totalChars: 300, usedChars: 300, truncated: false });
  await saveMock(profileId, { id: "utme-1", ...MOCK } as Parameters<typeof saveMock>[1]);
  await saveSsceMock(profileId, { id: "ssce-1", ...MOCK, kind: "objective" } as unknown as Parameters<typeof saveSsceMock>[1]);
  await saveIgcsePaper(profileId, { id: "igcse-1", ...MOCK, kind: "timed" } as unknown as Parameters<typeof saveIgcsePaper>[1]);
  await saveAttempt(profileId, { id: "sec.mathematics.algebra.linear-equations", answer: "Balance both sides", coverage: 50, savedAt: "2026-12-01T08:00:00.000Z", deadline: "2999-12-31T00:00:00.000Z" } as unknown as TeachBackAttempt);
  await createVivaSession(profileId, {
    kind: "scholarship",
    title: "Practice interview",
    source: { kind: "brief", totalChars: 35, truncated: false },
    sections: [{ id: "s1", title: "What you told the panel", text: "I want to study medicine at UNILAG.", askable: true }],
    settings: { length: "short", timerSeconds: null },
  });
  await createBoard(profileId, { title: "Working", paper: "graph" });
  const empty = { code: roomCode(Math.random), world: "regatta", status: "lobby", hostId: "h", level: "secondary", classLevel: "SS2", subjectId: "s", teamCount: 2, players: [], seed: "s", version: 0, createdAt: Date.now(), cards: [], game: null, feed: [], eventCount: 0, games: 0 } as const;
  expect(await insertRoom(join({ ...empty, players: [], cards: [], feed: [] }, profileId, "h", Date.now()).room)).toBe(true);
  // Nobody is both a teacher and a student, but one id with both shows that each eraser reaches its store.
  const at = "2026-12-01T08:00:00.000Z";
  await classRepo().putTeacher({ id: profileId, name: "Mrs Bello", consent: { at, noticeVersion: "x" }, createdAt: at });
  const classId = crypto.randomUUID();
  await classRepo().insertClass({ id: classId, teacherId: `other-${profileId.slice(0, 6)}`, code: newClassCode((n) => Math.floor(Math.random() * n)), joining: true, name: "SS2 Gold", level: "secondary", classLevel: "SS2", subjectIds: [], createdAt: at });
  expect(await classRepo().addMember({ id: crypto.randomUUID(), classId, profileId, name: "Zainab", joinedAt: at }, 10)).toBe(true);
  expect(await setTutorKey("sk-test-delete-me")).toBe(true);
  if (schoolsAvailable()) await seedSchoolLinks(profileId);
  await usageRepo().add({ day: "2026-12-21", profileId, feature: "tutor", calls: 1, inputTokens: 3000, outputTokens: 300, costMicros: 630 });
  return { profileId, username };
}

/** Someone who works at a school, is on its list, has a parent and a child, and has been written about in its record. */
async function seedSchoolLinks(profileId: string) {
  const { id: schoolId } = await insertSchool({ name: "Unity College", country: "NG", region: "Kano", town: "Kano", phone: "08031234567" });
  const repo = forSchool(schoolId);
  await repo.addStaff({ profileId, name: "Mrs Bello", admin: true });
  const klass = await repo.addClass({ level: "SS2", arm: "" });
  if (klass === "taken") throw new Error("taken");
  const listed = await repo.addStudents([{ classId: klass.id, name: "Zainab", admissionNo: null }]);
  if (listed === "taken") throw new Error("taken");
  await repo.changeStudent(listed[0]!.id, { profileId });
  const link = { via: "child", shares: null, consent: null } as const;
  await linkGuardian({ adultId: `parent-${unique()}`, childId: profileId, ...link });
  await linkGuardian({ adultId: profileId, childId: `child-${unique()}`, ...link });
  await createInvite({ grant: { kind: "guardian", childName: "Zainab" }, createdBy: profileId, childId: profileId });
  await record({ action: "password-reset", said: "Reset a password", actor: { id: "other", name: "Mr Sani" }, aboutId: profileId, schoolId });
  await record({ action: "staff-invited", said: "Invited someone", actor: { id: profileId, name: "Mrs Bello" }, schoolId });
}

/** Every file under the data folder, read as text (the db folder is binary and checked by query instead). */
function dataFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (name === "db") continue;
    if (statSync(full).isDirectory()) out.push(...dataFiles(full));
    else out.push(full);
  }
  return out;
}

describe.each(STORE_MODES)("deleteEverything (%s)", (mode) => {
  useStoreMode(mode);
  beforeEach(newBrowser);

  it("covers every store, and leaves nothing with the profile's id or sign-in name anywhere", async () => {
    const keep = await seedStudent(true);
    const gone = await seedStudent(true);
    // Schools and parents are kept in the database only.
    expect((await storesHolding(gone.profileId)).sort()).toEqual(ERASERS.map((e) => e.name).filter((name) => mode === "db" || name !== "school-links").sort());

    const logged = vi.spyOn(console, "info").mockImplementation(() => {});
    await deleteEverything(gone.profileId);
    expect(logged).toHaveBeenCalledTimes(1);
    const line = String(logged.mock.calls[0]?.[0]);
    expect(line).toMatch(/^\[privacy\] an account and all its data were deleted at \d{4}-/);
    expect(line).not.toContain(gone.profileId);
    expect(line).not.toContain(gone.username);
    logged.mockRestore();

    expect(await storesHolding(gone.profileId)).toEqual([]);
    expect(await auth.accountForProfile(gone.profileId)).toBeNull();
    expect(await auth.isTaken("username", gone.username)).toBe(false);
    // The other student is untouched.
    expect(await storesHolding(keep.profileId)).toContain("account");
    expect(await storesHolding(keep.profileId)).toContain("evidence");

    if (mode === "file") {
      for (const file of dataFiles(process.env.MINDSPARK_DATA_DIR as string)) {
        const text = readFileSync(file, "utf-8");
        expect(text.includes(gone.profileId), file).toBe(false);
        expect(text.includes(gone.username), file).toBe(false);
      }
      return;
    }

    // Database: every table with a profile id, and every sign-in row by name, are checked directly, not through the erasers.
    const { getDb } = await import("@/lib/server/db/client");
    const { schema, authLockouts, authRateLimits } = await import("@/lib/server/db/schema");
    const { count, eq, getTableColumns, getTableName, like } = await import("drizzle-orm");
    const db = await getDb();
    for (const table of Object.values(schema)) {
      const columns = getTableColumns(table) as Record<string, Parameters<typeof eq>[0]>;
      for (const name of ["profileId", "adultId", "childId", "aboutId", "actorId", "createdBy"]) {
        const column = columns[name];
        if (!column) continue;
        const [row] = await db.select({ n: count() }).from(table).where(eq(column, gone.profileId));
        expect(row?.n, `${getTableName(table)}.${name}`).toBe(0);
      }
    }
    // Sessions and credentials have no profile id: none may be left without a user (they go with it, by cascade).
    const { authAccounts, authSessions, authUsers } = await import("@/lib/server/db/schema");
    const users = (await db.select({ id: authUsers.id }).from(authUsers)).map((u) => u.id);
    expect((await db.select({ userId: authSessions.userId }).from(authSessions)).filter((s) => !users.includes(s.userId))).toEqual([]);
    expect((await db.select({ userId: authAccounts.userId }).from(authAccounts)).filter((a) => !users.includes(a.userId))).toEqual([]);
    expect(await db.select().from(authLockouts).where(like(authLockouts.key, `%${gone.username}%`))).toEqual([]);
    expect(await db.select().from(authRateLimits).where(like(authRateLimits.key, `%${gone.username}%`))).toEqual([]);
    expect(await db.select().from(authLockouts).where(like(authLockouts.key, `%${keep.username}%`))).toHaveLength(1);
  });

  it("deletes a guest's profile the same way, and running it again is harmless", async () => {
    const guest = await seedStudent(false);
    expect(await storesHolding(guest.profileId)).toContain("tutor-key");
    const logged = vi.spyOn(console, "info").mockImplementation(() => {});
    await deleteEverything(guest.profileId);
    await deleteEverything(guest.profileId);
    expect(String(logged.mock.calls[0]?.[0])).toContain("a guest profile");
    logged.mockRestore();
    expect(await storesHolding(guest.profileId)).toEqual([]);
  });

  it("'Start again' clears every store but keeps the account and today's AI usage (no free allowance reset)", async () => {
    const student = await seedStudent(true);
    await eraseLearningData(student.profileId);
    expect(await storesHolding(student.profileId)).toEqual(mode === "db" ? ["ai-usage", "school-links", "account"] : ["ai-usage", "account"]);
  });

  it("re-checks the password before a deletion, counting wrong ones towards the lockout", async () => {
    const student = await seedStudent(true);
    newBrowser();
    expect(await auth.signIn(student.username, "harmattan mornings")).toMatchObject({ ok: true });
    expect(await auth.confirmPassword("not my password")).toBe("mismatch");
    expect(await auth.confirmPassword("harmattan mornings")).toBe("ok");
    await auth.signOut();
    expect(await auth.confirmPassword("harmattan mornings")).toBe("mismatch"); // nobody signed in
  });
});
