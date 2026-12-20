// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_STUDENT_PROFILE } from "@/lib/domain/student/types";
import { clearTestCookies, testCookies } from "@/tests/helpers/cookie-jar";
import { newProfileId, STORE_MODES, useStoreMode } from "@/tests/helpers/store-modes";
import * as accounts from "@/lib/server/accounts/store";
import * as materials from "@/lib/server/materials/store";
import * as utmeMocks from "@/lib/server/utme/mock-store";
import * as profiles from "./store";
import * as keys from "./tutor-key-store";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => {
  const jar = await import("@/tests/helpers/cookie-jar");
  return { cookies: async () => jar.testCookies };
});

const SESSION = "mindspark-session";

describe.each(STORE_MODES)("profile, tutor key and account stores (%s)", (mode) => {
  useStoreMode(mode);
  beforeEach(() => clearTestCookies());

  it("reads nothing without a session, and a first write starts one", async () => {
    expect(await profiles.readProfile()).toBeNull();
    expect(await profiles.readProfileOrDefault()).toEqual(DEFAULT_STUDENT_PROFILE);

    await profiles.writeProfile({ ...DEFAULT_STUDENT_PROFILE, preferredName: "Ada" });
    const sessionId = testCookies.get(SESSION)?.value;
    expect(sessionId).toBeTruthy();
    expect(await profiles.currentSessionId()).toBe(sessionId);
    expect((await profiles.readProfile())?.preferredName).toBe("Ada");
  });

  it("updates a profile in place and fills defaults for fields an older profile lacks", async () => {
    const id = newProfileId();
    // A profile saved before `activity` and `studyMinutes` existed.
    const older: Partial<typeof DEFAULT_STUDENT_PROFILE> = { ...DEFAULT_STUDENT_PROFILE, xp: 40 };
    delete older.activity;
    delete older.studyMinutes;
    await profiles.writeProfileById(id, older as typeof DEFAULT_STUDENT_PROFILE);
    await profiles.startSession(id);

    const read = await profiles.readProfile();
    expect(read?.activity).toEqual({});
    expect(read?.studyMinutes).toEqual({});

    const updated = await profiles.updateProfile((current) => ({ ...current, xp: current.xp + 10 }));
    expect(updated.xp).toBe(50);
    expect((await profiles.readProfileById(id))?.xp).toBe(50);
  });

  it("keeps concurrent updates from overwriting each other", async () => {
    await profiles.writeProfile({ ...DEFAULT_STUDENT_PROFILE, xp: 0 });
    await Promise.all(Array.from({ length: 10 }, () => profiles.updateProfile((p) => ({ ...p, xp: p.xp + 1 }))));
    expect((await profiles.readProfile())?.xp).toBe(10);
  });

  it("logs out without losing the profile, and a reset removes the profile and everything that belongs to it", async () => {
    const id = newProfileId();
    await profiles.writeProfileById(id, { ...DEFAULT_STUDENT_PROFILE, preferredName: "Bayo" });
    await profiles.startSession(id);
    await profiles.endSession();
    expect(await profiles.readProfile()).toBeNull();
    expect((await profiles.readProfileById(id))?.preferredName).toBe("Bayo");

    await profiles.startSession(id);
    expect(await keys.setTutorKey("sk-test")).toBe(true);
    expect(await keys.getTutorKey()).toBe("sk-test");
    await materials.createMaterial(id, { title: "Notes", source: "paste", text: "x".repeat(200), totalChars: 200, usedChars: 200, truncated: false });
    await utmeMocks.saveMock(id, { id: "mock-1", kind: "full", sections: [], startedAt: "2026-01-01T00:00:00.000Z", deadline: "2026-01-01T02:00:00.000Z", answers: {}, flagged: [], shortfall: [] });

    await profiles.resetProfile();
    expect(testCookies.get(SESSION)).toBeUndefined();
    expect(await profiles.readProfileById(id)).toBeNull();
    await profiles.startSession(id);
    expect(await keys.getTutorKey()).toBeNull();
    expect(await materials.listMaterials(id)).toEqual([]);
    expect(await utmeMocks.listMocks(id)).toEqual([]);
  });

  it("keeps tutor keys per session and refuses to save one without a session", async () => {
    expect(await keys.setTutorKey("sk-none")).toBe(false);
    expect(await keys.getTutorKey()).toBeNull();
    await profiles.startSession(newProfileId());
    await keys.setTutorKey("sk-one");
    await keys.setTutorKey("sk-two");
    expect(await keys.getTutorKey()).toBe("sk-two");
    await keys.clearTutorKey();
    expect(await keys.getTutorKey()).toBeNull();
  });

  it("creates accounts once per email, finds them by email and by profile, and checks passwords", async () => {
    const profileId = newProfileId();
    const email = `${profileId}@example.com`;
    expect(await accounts.findAccount(email)).toBeNull();
    expect(await accounts.createAccount({ email, name: "Chioma", password: "correct horse", profileId })).toEqual({ ok: true });
    expect(await accounts.createAccount({ email, name: "Someone", password: "other", profileId: newProfileId() })).toEqual({ ok: false, reason: "exists" });

    const found = await accounts.findAccount(email);
    expect(found).toMatchObject({ email, name: "Chioma", profileId });
    expect(found?.passwordHash).not.toContain("correct horse");
    expect(Number.isNaN(Date.parse(found?.createdAt ?? ""))).toBe(false);
    expect((await accounts.accountForProfile(profileId))?.email).toBe(email);
    expect(await accounts.accountForProfile(newProfileId())).toBeNull();

    expect((await accounts.checkLogin(email, "correct horse"))?.profileId).toBe(profileId);
    expect(await accounts.checkLogin(email, "wrong")).toBeNull();
    expect(await accounts.checkLogin("nobody@example.com", "correct horse")).toBeNull();
  });
});
