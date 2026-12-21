import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Question } from "@/lib/content/schema";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { DEFAULT_STUDENT_PROFILE, type StudentProfile } from "@/lib/domain/student/types";

/**
 * The recording actions accept a confidence rating, check it on the server, and carry it into mastery, the
 * notebook and the evidence log. The profile and content are in-memory fakes; the evidence store is a recorder.
 */
const PROFILE_ID = "1b7a2c3d-0000-4000-8000-000000000003";
const SUB = "sec.mathematics.algebra.linear-equations";
const MCQ = { id: `${SUB}.q001`, subtopicId: SUB, type: "mcq", difficulty: 2, stem: "2x = 4", explanation: "Divide by 2.", correctOptionId: "b", options: ["a", "b", "c", "d"].map((id) => ({ id, text: id })) } as unknown as Question;
const MCQ2 = { ...MCQ, id: `${SUB}.q002` } as Question;
const QUESTIONS = new Map([MCQ, MCQ2].map((q) => [q.id, q]));

const state = vi.hoisted(() => ({ profile: null as unknown as StudentProfile }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/content/loader", () => ({ getQuestionById: (id: string) => QUESTIONS.get(id) ?? null, getContentIndex: () => ({}), getSubject: () => null }));
vi.mock("@/lib/server/profile/store", () => ({
  readProfile: async () => state.profile,
  readProfileOrDefault: async () => state.profile,
  writeProfile: async (p: StudentProfile) => (state.profile = p),
  updateProfile: async (fn: (p: StudentProfile) => StudentProfile) => (state.profile = fn(state.profile)),
  currentSessionId: async () => PROFILE_ID,
  resetProfile: async () => {},
}));

const { setEvidenceStore } = await import("@/lib/server/evidence/store");
const { submitAnswer } = await import("@/features/learning/server/answer-actions");
const { submitQuiz } = await import("@/features/quiz/server/actions");
const { saveAskConfidence } = await import("@/features/profile/server/learning-actions");

let written: EvidenceEvent[];
const answers = () => written.filter((e) => e.k === "answer");

beforeEach(() => {
  written = [];
  setEvidenceStore({ append: (_id, events) => void written.push(...events), read: () => [], clear: () => {} });
  state.profile = { ...DEFAULT_STUDENT_PROFILE, onboarded: true } as StudentProfile;
});

describe("submitAnswer and confidence", () => {
  it.each([0, 4, -1, 2.5, "3", Number.NaN])("rejects %s and records nothing", async (bad) => {
    const result = await submitAnswer(MCQ.id, { optionId: "b" }, { confidence: bad as number });
    expect(result).toEqual({ error: "Confidence must be 1, 2 or 3" });
    expect(state.profile.mastery).toEqual({});
    expect(written).toEqual([]);
  });

  it("a right guess counts for less, says so, and comes back in a few days", async () => {
    const result = await submitAnswer(MCQ.id, { optionId: "b" }, { confidence: 1, surface: "practice" });
    if ("error" in result) throw new Error(result.error);
    expect(result.masteryDelta).toBe(8);
    expect(result.reason).toBe("Correct, but you were guessing, so it counts for less.");
    expect(result.confidenceNote).toEqual({ tone: "guess", text: "Right, but you were guessing. It will come back in a few days to make sure." });
    expect(result.notebookOutcome).toBe("guessed");
    expect(result.notebookNote).toBeUndefined();
    expect(state.profile.mistakes?.items).toEqual([expect.objectContaining({ questionId: MCQ.id, misses: 0 })]);
    expect(answers()).toEqual([expect.objectContaining({ q: MCQ.id, ok: true, conf: 1 })]);
  });

  it("a confident miss is flagged and marks the subtopic for an early return", async () => {
    const result = await submitAnswer(MCQ.id, { optionId: "a" }, { confidence: 3 });
    if ("error" in result) throw new Error(result.error);
    expect(result.confidenceNote?.tone).toBe("surprise");
    expect(state.profile.mastery[SUB].returnBy).toBeDefined();
    expect(answers()).toEqual([expect.objectContaining({ ok: false, conf: 3 })]);
  });

  it("an unrated answer is recorded without a rating, as before", async () => {
    const result = await submitAnswer(MCQ.id, { optionId: "b" });
    if ("error" in result) throw new Error(result.error);
    expect(result.confidenceNote).toBeUndefined();
    expect(answers()[0]).not.toHaveProperty("conf");
  });
});

describe("submitQuiz and confidence", () => {
  it("rejects the whole paper when any rating is out of range, before grading anything", async () => {
    const result = await submitQuiz([
      { questionId: MCQ.id, answer: { optionId: "b" }, confidence: 2 },
      { questionId: MCQ2.id, answer: { optionId: "b" }, confidence: 7 },
    ]);
    expect(result).toEqual({ error: "Confidence must be 1, 2 or 3" });
    expect(state.profile.mastery).toEqual({});
    expect(written).toEqual([]);
  });

  it("carries ratings into the log and mastery, and drops a rating on a blank", async () => {
    const result = await submitQuiz([
      { questionId: MCQ.id, answer: { optionId: "b" }, confidence: 1 },
      { questionId: MCQ2.id, answer: {}, confidence: 3 },
    ]);
    expect("items" in result).toBe(true);
    expect(answers().map((e) => [e.q, e.ok, e.conf])).toEqual([
      [MCQ.id, true, 1],
      [MCQ2.id, false, undefined],
    ]);
    // A right guess gains half (15 → 8), the blank costs nothing below zero.
    expect(state.profile.mastery[SUB].score).toBe(5);
  });
});

describe("saveAskConfidence", () => {
  it("saves a real boolean and rejects anything else", async () => {
    expect(await saveAskConfidence(false)).toEqual({ ok: true });
    expect(state.profile.preferences?.askConfidence).toBe(false);
    expect(await saveAskConfidence("no")).toEqual({ ok: false });
    expect(state.profile.preferences?.askConfidence).toBe(false);
  });
});
