import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Question } from "@/lib/content/schema";
import { EVENT_CAP, type MockEvent } from "@/lib/domain/exam-analytics/types";
import { DEFAULT_STUDENT_PROFILE, type StudentProfile } from "@/lib/domain/student/types";

/**
 * The coach's event trail is written by the server only. The browser can say which question is on screen and
 * send its answers; every time in the trail is the server's clock, whatever else the browser sends.
 */
const PROFILE_ID = "1b7a2c3d-0000-4000-8000-000000000009";
const SUB = "sec.physics.motion.velocity";
const q = (n: number) => ({ id: `${SUB}.q00${n}`, subtopicId: SUB, type: "mcq", difficulty: 2, stem: "?", explanation: "Because.", correctOptionId: "a", options: ["a", "b", "c", "d"].map((id) => ({ id, text: id })), examMeta: { board: "JAMB" } }) as unknown as Question;
const QUESTIONS = new Map([q(1), q(2), q(3)].map((x) => [x.id, x]));
const [Q1, Q2, Q3] = [...QUESTIONS.keys()];

const state = vi.hoisted(() => ({ profile: null as unknown as StudentProfile, stored: "" }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/content/loader", () => ({ getQuestionById: (id: string) => QUESTIONS.get(id) ?? null, getContentIndex: () => ({}), getSubject: () => null }));
vi.mock("@/lib/content/utme", () => ({ getUtmeContent: () => ({}), utmeSubject: () => null }));
vi.mock("@/lib/content/ssce", () => ({ getSsceContent: () => ({}), ssceSubject: () => null }));
vi.mock("@/lib/server/profile/store", () => ({ updateProfile: async (fn: (p: StudentProfile) => StudentProfile) => (state.profile = fn(state.profile)), readProfile: async () => state.profile }));
vi.mock("@/lib/server/evidence/store", () => ({ logEvidence: async () => {} }));
const access = async () => ({ ok: true, profileId: PROFILE_ID, profile: state.profile });
vi.mock("@/lib/server/utme/access", () => ({ utmeAccess: access }));
vi.mock("@/lib/server/ssce/access", () => ({ ssceAccess: access }));
vi.mock("@/lib/server/utme/bank", () => ({ subjectPool: () => [], lineForQuestion: () => undefined }));
vi.mock("@/lib/server/ssce/bank", () => ({ objectivePool: () => [], lineForQuestion: () => undefined }));
vi.mock("@/lib/server/utme/service", () => ({ todayIso: () => "2026-12-20", refreshTargets: () => [], answeredSet: () => new Set() }));

// A store that copies on every read and write, with a pause on reads, like a real one: two actions arriving
// together would each overwrite the other without the session lock.
const tick = () => new Promise((r) => setTimeout(r, 5));
const getMock = async () => {
  await tick();
  return state.stored ? JSON.parse(state.stored) : null;
};
const saveMock = async (_p: string, s: unknown) => {
  await tick();
  state.stored = JSON.stringify(s);
};
// The file store's `updateMockWith`: the in-process lock round a read and a write of this slow store.
const updateMockWith = async (_p: string, id: string, fn: (s: unknown) => Promise<{ result: unknown; write?: unknown }> | { result: unknown; write?: unknown }) => {
  const { withSessionLock } = await import("@/lib/server/exams/session-lock");
  return withSessionLock(id, async () => {
    const { result, write } = await fn(await getMock());
    if (write) await saveMock(_p, write);
    return result;
  });
};
vi.mock("@/lib/server/utme/mock-store", () => ({ getMock, activeMock: () => null, saveMock, updateMock: saveMock, updateMockWith, GRACE_MS: 30_000 }));
vi.mock("@/lib/server/ssce/mock-store", () => ({ getSsceMock: getMock, activeSsceMock: () => null, saveSsceMock: saveMock, updateSsceMock: saveMock, updateSsceMockWith: updateMockWith, GRACE_MS: 30_000 }));

const { saveMockProgress, markMockView, submitMock } = await import("@/features/utme/server/mock-actions");
const { markSsceMockView, saveSsceMockProgress } = await import("@/features/ssce/server/mock-actions");

const START = Date.parse("2026-12-01T09:00:00.000Z");
const at = (s: number) => new Date(START + s * 1000).toISOString();
const session = () => JSON.parse(state.stored) as { events?: MockEvent[]; answers: Record<string, string>; masteryBefore?: Record<string, number> };

function startSession(extra: Record<string, unknown> = {}) {
  state.stored = JSON.stringify({ id: "m1", kind: "full", sections: [{ subjectId: "sec.physics", questionIds: [Q1, Q2, Q3] }], startedAt: at(0), deadline: at(600), answers: {}, flagged: [], shortfall: [], ...extra });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(START + 30_000);
  state.profile = {
    ...DEFAULT_STUDENT_PROFILE,
    mastery: { [SUB]: { subtopicId: SUB, score: 72, state: "proficient", evidenceCount: 9, lastPractisedAt: null } },
    utme: { subjectIds: [], examDate: "2027-05-01", minutesPerDay: { weekday: 30, weekend: 60 }, setupAt: "2026-01-01", lineStats: {}, mocks: [], reviewQueue: [], planDays: {} },
  } as StudentProfile;
  startSession();
});

afterEach(() => vi.useRealTimers());

describe("the browser cannot set times", () => {
  it("stamps views with the server clock and ignores anything but a question id", async () => {
    await markMockView("m1", Q1);
    vi.setSystemTime(START + 75_000);
    await markMockView("m1", { q: Q2, t: "2020-01-01T00:00:00.000Z" } as unknown as string);
    await markMockView("m1", `${Q2}?t=2020`);
    await markMockView("m1", Q2);
    expect(session().events).toEqual([
      { t: at(30), q: Q1, e: "view" },
      { t: at(75), q: Q2, e: "view" },
    ]);
  });

  it("stamps answers with the server clock and drops anything that is not an option", async () => {
    await saveMockProgress("m1", { [Q1]: "b", t: "2020-01-01T00:00:00.000Z", [Q2]: "2020-01-01" } as Record<string, string>, []);
    vi.setSystemTime(START + 90_000);
    await saveMockProgress("m1", { [Q1]: "a" }, [Q1, "2020-01-01"]);
    expect(session().answers).toEqual({ [Q1]: "a" });
    expect(session().events).toEqual([
      { t: at(30), q: Q1, e: "answer", opt: "b" },
      { t: at(90), q: Q1, e: "change", opt: "a" },
      { t: at(90), q: Q1, e: "flag" },
    ]);
  });

  it("refuses pings once the time is up", async () => {
    vi.setSystemTime(START + 700_000);
    expect(await markMockView("m1", Q1)).toEqual({ ok: false });
    expect(session().events).toBeUndefined();
  });

  it("does the same for WAEC/NECO papers", async () => {
    await markSsceMockView("m1", Q3);
    await saveSsceMockProgress("m1", { [Q3]: "c" }, []);
    expect(session().events).toEqual([
      { t: at(30), q: Q3, e: "view" },
      { t: at(30), q: Q3, e: "answer", opt: "c" },
    ]);
  });
});

describe("the trail", () => {
  it("keeps both of two actions that arrive together", async () => {
    await Promise.all([saveMockProgress("m1", { [Q1]: "a" }, []), markMockView("m1", Q2)]);
    expect(session().answers).toEqual({ [Q1]: "a" });
    expect(session().events?.map((e) => e.e).sort()).toEqual(["answer", "view"]);
  });

  it("stops growing at the cap without refusing the autosave", async () => {
    startSession({ events: Array.from({ length: EVENT_CAP }, () => ({ t: at(1), q: Q1, e: "flag" })) });
    expect(await markMockView("m1", Q2)).toEqual({ ok: true });
    expect(await saveMockProgress("m1", { [Q2]: "a" }, [])).toEqual({ ok: true });
    expect(session().events).toHaveLength(EVENT_CAP);
    expect(session().answers).toEqual({ [Q2]: "a" });
  });

  it("records the final answers at submission and the mastery the paper started from", async () => {
    await saveMockProgress("m1", { [Q1]: "a" }, []);
    vi.setSystemTime(START + 120_000);
    await submitMock("m1", { [Q1]: "b", [Q2]: "a" }, []);
    expect(session().events?.slice(1)).toEqual([
      { t: at(120), q: Q1, e: "change", opt: "b" },
      { t: at(120), q: Q2, e: "answer", opt: "a" },
    ]);
    expect(session().masteryBefore).toEqual({ [SUB]: 72 });
  });

  it("an old session without a trail still saves and submits", async () => {
    expect(await saveMockProgress("m1", {}, [])).toEqual({ ok: true });
    expect(session().events).toBeUndefined();
    expect(await submitMock("m1", { [Q1]: "a" }, [])).toEqual({ ok: true });
  });
});
