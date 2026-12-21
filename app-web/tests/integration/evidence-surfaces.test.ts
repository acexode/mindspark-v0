import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Question } from "@/lib/content/schema";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { DEFAULT_STUDENT_PROFILE, type StudentProfile } from "@/lib/domain/student/types";

/**
 * Every graded answer, on every surface, must leave exactly one `answer` event in the evidence log.
 * The profile, content and exam stores are replaced with in-memory fakes; the evidence store is a recorder.
 */
const PROFILE_ID = "1b7a2c3d-0000-4000-8000-000000000002";
const SUB = "sec.mathematics.algebra.linear-equations";
const MCQ = { id: `${SUB}.q001`, subtopicId: SUB, type: "mcq", difficulty: 2, stem: "2x = 4", explanation: "Divide by 2.", correctOptionId: "b", options: ["a", "b", "c", "d"].map((id) => ({ id, text: id })), examMeta: { board: "JAMB" } } as unknown as Question;
const MCQ2 = { ...MCQ, id: `${SUB}.q002` } as Question;
const NUMERIC = { id: `${SUB}.q003`, subtopicId: SUB, type: "numeric", difficulty: 1, stem: "1+1", explanation: "Add.", correctValue: 2 } as unknown as Question;
const SOLVE = { id: `${SUB}.q005`, subtopicId: SUB, type: "numeric", difficulty: 1, stem: "Solve $2x + 3 = 11$.", explanation: "Take 3, halve.", correctValue: 4 } as unknown as Question;
const THEORY = { id: `${SUB}.q004`, subtopicId: SUB, type: "theory", difficulty: 3, stem: "Explain.", explanation: "Model.", markingGuide: ["one", "two", "three"], examMeta: { board: "WAEC" } } as unknown as Question;
const QUESTIONS = new Map([MCQ, MCQ2, NUMERIC, THEORY, SOLVE].map((q) => [q.id, q]));

const state = vi.hoisted(() => ({ profile: null as unknown as StudentProfile, session: null as Record<string, unknown> | null }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/content/loader", () => ({ getQuestionById: (id: string) => QUESTIONS.get(id) ?? null, getContentIndex: () => ({}), getSubject: () => null }));
vi.mock("@/lib/content/utme", () => ({ getUtmeContent: () => ({}), utmeSubject: () => null }));
vi.mock("@/lib/content/ssce", () => ({ getSsceContent: () => ({}), ssceSubject: () => null }));
vi.mock("@/lib/server/profile/store", () => ({
  readProfile: async () => state.profile,
  readProfileOrDefault: async () => state.profile,
  writeProfile: async (p: StudentProfile) => (state.profile = p),
  updateProfile: async (fn: (p: StudentProfile) => StudentProfile) => (state.profile = fn(state.profile)),
  currentSessionId: async () => PROFILE_ID,
  resetProfile: async () => {},
}));
const access = async () => ({ ok: true, profileId: PROFILE_ID, profile: state.profile });
vi.mock("@/lib/server/utme/access", () => ({ utmeAccess: access }));
vi.mock("@/lib/server/ssce/access", () => ({ ssceAccess: access }));
vi.mock("@/lib/server/utme/bank", () => ({ lineForQuestion: () => undefined, subjectPool: () => [], publicQuestions: () => ({ questions: [], passages: {} }) }));
vi.mock("@/lib/server/ssce/bank", () => ({ lineForQuestion: () => undefined, objectivePool: () => [], publicSsceQuestions: () => ({ questions: [], passages: {} }) }));
vi.mock("@/lib/server/utme/service", () => ({ todayIso: () => "2026-12-20", refreshTargets: () => [], answeredSet: () => new Set(), buildToday: () => null }));
const updateMockWith = async (_p: string, _id: string, fn: (s: unknown) => Promise<{ result: unknown }> | { result: unknown }) => (await fn(state.session)).result;
const mockStore = { getMock: () => state.session, activeMock: () => null, saveMock: () => {}, updateMock: () => true, updateMockWith, GRACE_MS: 30_000 };
vi.mock("@/lib/server/utme/mock-store", () => mockStore);
vi.mock("@/lib/server/ssce/mock-store", () => ({ getSsceMock: mockStore.getMock, activeSsceMock: mockStore.activeMock, saveSsceMock: mockStore.saveMock, updateSsceMock: mockStore.updateMock, updateSsceMockWith: updateMockWith, GRACE_MS: 30_000 }));

vi.mock("@/lib/server/maths-workspace/problems", async () => {
  const { problemFromQuestion } = await import("@/lib/domain/maths-workspace/problems");
  return { resolveProblem: (ref: string) => (ref === `q:${SOLVE.id}` ? problemFromQuestion(SOLVE) : null) };
});

const { setEvidenceStore } = await import("@/lib/server/evidence/store");
const { submitAnswer } = await import("@/features/learning/server/answer-actions");
const { recordLessonVisit } = await import("@/features/learning/server/actions");
const { submitQuiz } = await import("@/features/quiz/server/actions");
const { answerPractice } = await import("@/features/utme/server/practice-actions");
const { submitMock } = await import("@/features/utme/server/mock-actions");
const { answerObjective } = await import("@/features/ssce/server/practice-actions");
const { submitSsceMock } = await import("@/features/ssce/server/mock-actions");
const { saveTheoryMarks } = await import("@/features/ssce/server/theory-actions");
const { submitWorkspaceAnswer } = await import("@/features/maths-workspace/server/actions");

let written: Array<{ profileId: string; events: EvidenceEvent[] }>;
const answers = () => written.flatMap((w) => w.events).filter((e) => e.k === "answer");

function mockSession(kind: string) {
  const now = Date.now();
  return { id: "mock-1", kind, sections: [{ subjectId: "sec.mathematics", questionIds: [MCQ.id, MCQ2.id] }], startedAt: new Date(now - 60_000).toISOString(), deadline: new Date(now + 3_600_000).toISOString(), answers: {}, flagged: [], shortfall: [] };
}

beforeEach(() => {
  written = [];
  setEvidenceStore({ append: (profileId, events) => void written.push({ profileId, events: [...events] }), read: () => [], clear: () => {} });
  state.profile = { ...DEFAULT_STUDENT_PROFILE, utme: { subjectIds: [], examDate: "2027-05-01", minutesPerDay: { weekday: 30, weekend: 60 }, setupAt: "2026-01-01", lineStats: {}, mocks: [], reviewQueue: [], planDays: {} } } as StudentProfile;
  state.session = null;
});

afterEach(() => vi.restoreAllMocks());

describe("one answer event per graded answer", () => {
  it.each([
    ["practice", undefined, "practice"],
    ["a lesson check", "lesson", "lesson"],
    ["the mistakes notebook", "notebook", "notebook"],
  ] as const)("single answer from %s", async (_label, surface, src) => {
    await submitAnswer(MCQ.id, { optionId: "c" }, { surface, ms: 4200 });
    expect(answers()).toEqual([expect.objectContaining({ q: MCQ.id, sub: SUB, ok: false, opt: "c", src, ms: 4200 })]);
    expect(written[0].profileId).toBe(PROFILE_ID);
  });

  it("a typed answer carries no option", async () => {
    await submitAnswer(NUMERIC.id, { value: 2 });
    expect(answers()).toEqual([expect.not.objectContaining({ opt: expect.anything() })]);
    expect(answers()[0]).toMatchObject({ ok: true, src: "practice" });
  });

  it("an answer that needs manual review is not graded, so it writes nothing", async () => {
    await submitAnswer(THEORY.id, { text: "my answer" });
    expect(answers()).toEqual([]);
  });

  it("a quiz writes one event per graded question, blanks included", async () => {
    await submitQuiz([{ questionId: MCQ.id, answer: { optionId: "b" } }, { questionId: MCQ2.id, answer: {} }, { questionId: THEORY.id, answer: { text: "x" } }]);
    expect(answers().map((e) => [e.q, e.ok, e.src, "opt" in e ? e.opt : undefined])).toEqual([
      [MCQ.id, true, "quiz", "b"],
      [MCQ2.id, false, "quiz", undefined],
    ]);
  });

  it("UTME practice", async () => {
    await answerPractice(MCQ.id, "b");
    expect(answers()).toEqual([expect.objectContaining({ q: MCQ.id, ok: true, opt: "b", src: "utme" })]);
  });

  it("a UTME mock: one per question and one exam event", async () => {
    state.session = mockSession("full");
    await submitMock("mock-1", { [MCQ.id]: "b" }, []);
    expect(answers().map((e) => [e.q, e.ok, e.src])).toEqual([[MCQ.id, true, "utme"], [MCQ2.id, false, "utme"]]);
    expect(written.flatMap((w) => w.events).filter((e) => e.k === "exam")).toEqual([expect.objectContaining({ session: "mock-1", kind: "utme-full" })]);
  });

  it("SSCE objective practice", async () => {
    await answerObjective(MCQ.id, "a");
    expect(answers()).toEqual([expect.objectContaining({ q: MCQ.id, ok: false, opt: "a", src: "ssce" })]);
  });

  it("an SSCE objective paper", async () => {
    state.session = mockSession("objective");
    await submitSsceMock("mock-1", { [MCQ2.id]: "b" }, []);
    expect(answers().map((e) => [e.q, e.ok, e.src])).toEqual([[MCQ.id, false, "ssce"], [MCQ2.id, true, "ssce"]]);
  });

  it("an SSCE theory answer, counted right at 60% of its points", async () => {
    await saveTheoryMarks(THEORY.id, "A full written answer to the question.", [0, 1], "self");
    expect(answers()).toEqual([expect.objectContaining({ q: THEORY.id, ok: true, src: "ssce" })]);
    expect(answers()[0]).not.toHaveProperty("opt");
  });

  it("a finished step-by-step solution: one answer event, from the workspace", async () => {
    const result = await submitWorkspaceAnswer(`q:${SOLVE.id}`, ["2x=8", "x=4"], { hintsUsed: 1, slips: 2, ms: 9000 });
    expect(result).toMatchObject({ ok: true, result: { correct: true } });
    expect(answers()).toEqual([expect.objectContaining({ q: SOLVE.id, ok: true, src: "workspace", ms: 9000 })]);
    expect(state.profile.mastery[SUB]).toBeDefined();
  });

  it("working lines grade nothing: an unfinished or broken solution writes no event", async () => {
    expect(await submitWorkspaceAnswer(`q:${SOLVE.id}`, ["2x=8"])).toMatchObject({ ok: false });
    expect(await submitWorkspaceAnswer(`q:${SOLVE.id}`, ["2x=14", "x=7"])).toMatchObject({ ok: false });
    expect(answers()).toEqual([]);
  });

  it("a lesson visit writes one lesson event", async () => {
    await recordLessonVisit("sec.mathematics", SUB);
    expect(written.flatMap((w) => w.events)).toEqual([expect.objectContaining({ k: "lesson", sub: SUB })]);
  });

  it("a failing evidence store never changes the answer result", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    setEvidenceStore({ append: () => { throw new Error("disk full"); }, read: () => [], clear: () => {} });
    const result = await submitAnswer(MCQ.id, { optionId: "b" });
    expect(result).toMatchObject({ correct: true, pendingReview: false });
    expect(state.profile.mastery[SUB]).toBeDefined();
    expect(warn).toHaveBeenCalledTimes(1);
  });
});
