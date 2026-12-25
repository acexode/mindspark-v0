// @vitest-environment node
import { gunzipSync } from "node:zlib";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_STUDENT_PROFILE } from "@/lib/domain/student/types";
import { clearTestCookies, testRequest } from "@/tests/helpers/cookie-jar";
import { newProfileId, STORE_MODES, useStoreMode } from "@/tests/helpers/store-modes";
import * as auth from "@/lib/server/auth";
import { appendEvidence, readEvidence } from "@/lib/server/evidence/store";
import { createMaterial, listMaterials } from "@/lib/server/materials/store";
import { readProfile, writeProfile } from "@/lib/server/profile/store";
import { setTutorKey } from "@/lib/server/profile/tutor-key-store";
import { listMocks, saveMock, type MockSession } from "@/lib/server/utme/mock-store";
import { confirmImport, exportCurrentProfile, previewImport } from "./service";
import { applyRestore } from "./transfer";
import type { RestorePlan } from "@/lib/domain/portable/restore-plan";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => {
  const jar = await import("@/tests/helpers/cookie-jar");
  return { cookies: async () => jar.testCookies, headers: async () => jar.testHeaders };
});

// Sign-up hashes a real password (scrypt at the production cost).
vi.setConfig({ testTimeout: 30_000 });

const SUB = "sec.mathematics.algebra.linear-equations";
let browser = 0;
function newBrowser(): void {
  clearTestCookies();
  browser += 1;
  testRequest.headers.set("x-forwarded-for", `198.51.100.${browser}`);
}

async function signUp(password = "a long pass phrase") {
  const identifier = `kemi.${Math.random().toString(36).slice(2, 8)}`;
  const profileId = newProfileId();
  expect(await auth.signUp({ kind: "username", identifier, name: "Kemi", password, profileId })).toEqual({ ok: true });
  return { identifier, profileId, password };
}

/** A laptop student: a guest profile with answers, a material, a finished mock and a tutor key. */
async function laptopStudent(): Promise<string> {
  await writeProfile({ ...DEFAULT_STUDENT_PROFILE, preferredName: "Kemi", classLevel: "SS3", onboarded: true, selectedSubjectIds: ["sec.mathematics"], xp: 40 });
  const profileId = (await auth.currentProfileId()) ?? "";
  await appendEvidence(profileId, [
    { k: "lesson", at: "2026-12-01T09:00:00.000Z", sub: SUB },
    { k: "answer", at: "2026-12-01T09:05:00.000Z", q: `${SUB}.q001`, sub: SUB, ok: true, src: "practice" },
  ]);
  await createMaterial(profileId, { title: "Notes", source: "paste", text: "Photosynthesis makes sugar.", totalChars: 27, usedChars: 27, truncated: false });
  const mock = { id: "mock-1", kind: "full", sections: [], startedAt: "2026-12-02T09:00:00.000Z", deadline: "2026-12-02T11:00:00.000Z", answers: {}, flagged: [], shortfall: [], submittedAt: "2026-12-02T10:00:00.000Z" };
  await saveMock(profileId, mock as unknown as MockSession);
  await setTutorKey("sk-test-not-a-real-key-1234567890");
  return profileId;
}

describe.each(STORE_MODES)("profile export and import (%s)", (mode) => {
  useStoreMode(mode);
  beforeEach(newBrowser);

  it("moves a laptop student's progress into a new account, with provenance, and only once", async () => {
    await laptopStudent();
    const exported = await exportCurrentProfile("tin roof");
    expect(exported.ok).toBe(true);
    if (!exported.ok) return;

    newBrowser();
    const { profileId } = await signUp();
    const preview = await previewImport(exported.bytes, "tin roof");
    expect(preview).toMatchObject({ ok: true, preview: { name: "Kemi", classLevel: "SS3", answers: 1, materials: 1, exams: 1, blocked: false, encrypted: true } });
    expect(preview.ok && preview.preview.subjects).toEqual(["Mathematics"]);

    expect(await confirmImport(exported.bytes, "tin roof", new Date("2026-12-21T10:00:00.000Z"))).toEqual({ ok: true, answers: 1 });
    expect(await readProfile()).toMatchObject({ preferredName: "Kemi", xp: 40, imports: [{ at: "2026-12-21T10:00:00.000Z", answers: 1 }] });
    const events = await readEvidence(profileId);
    expect(events.map((e) => e.k)).toEqual(["lesson", "answer", "import"]);
    expect((await listMaterials(profileId)).map((m) => m.title)).toEqual(["Notes"]);
    expect((await listMocks(profileId)).map((m) => m.id)).toEqual(["mock-1"]);

    // Now the account has progress: the same file again is refused, and nothing doubles.
    expect(await confirmImport(exported.bytes, "tin roof")).toMatchObject({ ok: false, status: 409, problem: "has-progress" });
    expect(await previewImport(exported.bytes, "tin roof")).toMatchObject({ ok: true, preview: { blocked: true } });
    expect(await readEvidence(profileId)).toHaveLength(3);
  });

  it("never puts the password, a session or the tutor key in the file", async () => {
    await laptopStudent();
    newBrowser();
    const { identifier, password } = await signUp("purple umbrella 42");
    await writeProfile({ ...DEFAULT_STUDENT_PROFILE, preferredName: "Kemi" });
    await setTutorKey("sk-test-not-a-real-key-1234567890");
    const exported = await exportCurrentProfile();
    expect(exported.ok).toBe(true);
    if (!exported.ok) return;
    const text = gunzipSync(exported.bytes).toString("utf-8");
    expect(text).toContain(identifier); // the student's own sign-in name, so they can see what we hold
    expect(text).not.toContain(password);
    expect(text).not.toMatch(/scrypt:|sk-test|passwordHash|"token"/);
  });

  it("asks a guest to sign up before importing, and lets a guest export", async () => {
    await laptopStudent();
    const exported = await exportCurrentProfile();
    expect(exported.ok).toBe(true);
    if (!exported.ok) return;
    newBrowser();
    expect(await previewImport(exported.bytes)).toMatchObject({ ok: false, status: 403, problem: "guest" });
    expect(await confirmImport(exported.bytes)).toMatchObject({ ok: false, problem: "guest" });
  });

  it("refuses a weak export password and a browser with nothing to export", async () => {
    expect(await exportCurrentProfile()).toMatchObject({ ok: false, status: 404 });
    await laptopStudent();
    expect(await exportCurrentProfile("abc")).toMatchObject({ ok: false, status: 400 });
  });

  it("refuses an import into an account that already has answers", async () => {
    await laptopStudent();
    const exported = await exportCurrentProfile();
    if (!exported.ok) throw new Error("export failed");
    newBrowser();
    const { profileId } = await signUp();
    await appendEvidence(profileId, [{ k: "answer", at: "2026-12-20T09:05:00.000Z", q: `${SUB}.q009`, sub: SUB, ok: true, src: "practice" }]);
    expect(await confirmImport(exported.bytes)).toMatchObject({ ok: false, problem: "has-progress" });
    expect(await readEvidence(profileId)).toHaveLength(1);
  });

  it("lands one of two imports sent together, and never both", async () => {
    await laptopStudent();
    const exported = await exportCurrentProfile();
    if (!exported.ok) throw new Error("export failed");
    newBrowser();
    const { profileId } = await signUp();
    const outcomes = await Promise.all([confirmImport(exported.bytes), confirmImport(exported.bytes)]);
    expect(outcomes.filter((o) => o.ok)).toHaveLength(1);
    expect(outcomes.find((o) => !o.ok)).toMatchObject({ status: 409, problem: "has-progress" });
    expect(await readEvidence(profileId)).toHaveLength(3);
    expect(await listMocks(profileId)).toHaveLength(1);
  });

  it("leaves nothing behind when a restore fails part-way (db: one transaction; file: cleaned up)", async () => {
    newBrowser();
    const { profileId } = await signUp();
    const mock = { id: "mock-x", kind: "full", sections: [], startedAt: "2026-12-02T09:00:00.000Z", deadline: "2026-12-02T11:00:00.000Z", answers: {}, flagged: [], shortfall: [], submittedAt: "2026-12-02T10:00:00.000Z" };
    const plan: RestorePlan = {
      // The profile is written last; a value JSON cannot hold makes that last write fail after the rest went in.
      profile: { ...DEFAULT_STUDENT_PROFILE, preferredName: "Kemi", xp: BigInt(10) as unknown as number },
      events: [{ k: "answer", at: "2026-12-01T09:05:00.000Z", q: `${SUB}.q001`, sub: SUB, ok: true, src: "practice" }],
      materials: [],
      sessions: { "utme-mocks": [mock], "ssce-mocks": [], "teach-back": [], homework: [], "igcse-papers": [] } as unknown as RestorePlan["sessions"],
    };
    await expect(applyRestore(profileId, plan)).rejects.toThrow();
    expect(await readEvidence(profileId)).toEqual([]);
    expect(await listMocks(profileId)).toEqual([]);
  });
});
