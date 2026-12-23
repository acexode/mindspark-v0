import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Question } from "@/lib/content/schema";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { DEFAULT_STUDENT_PROFILE, type StudentProfile } from "@/lib/domain/student/types";

/**
 * After grading, a wrong option that maps to a catalogued misconception comes back with its student-facing note,
 * on every surface that shows feedback; exam-prep practice also takes a confidence rating. Content, profile and
 * exam stores are in-memory fakes.
 */
const PROFILE_ID = "1b7a2c3d-0000-4000-8000-000000000004";
const SUB = "sec.mathematics.algebra.linear-equations";
const MC = "sec.mathematics.mc.divides-only-one-term";
const MCQ = {
  id: `${SUB}.q001`, subtopicId: SUB, type: "mcq", difficulty: 2, stem: "2x = 4", explanation: "Divide by 2.", correctOptionId: "b",
  options: ["a", "b", "c", "d"].map((id) => ({ id, text: id })), examMeta: { board: "JAMB" }, optionMisconceptions: { c: MC },
} as unknown as Question;
const QUESTIONS = new Map([[MCQ.id, MCQ]]);
const MISCONCEPTION = {
  id: MC, name: "Dividing only one term", description: "Teacher-only notes about the slip, never sent to a student.",
  studentWording: "You sometimes divide one term and forget the rest of that side.", subtopicIds: [SUB],
  remedy: { lessonIds: [`${SUB}.lesson`], probeQuestionIds: [MCQ.id] },
};
const PLACE = {
  subject: { id: "sec.mathematics", level: "secondary" }, topic: { id: "sec.mathematics.algebra", classLevels: ["SS1"] }, subtopic: { id: SUB, name: "Linear equations" },
};

const state = vi.hoisted(() => ({ profile: null as unknown as StudentProfile }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/content/loader", () => ({
  getQuestionById: (id: string) => QUESTIONS.get(id) ?? null,
  getMisconception: (id: string) => (id === MC ? MISCONCEPTION : null),
  getSubtopic: (id: string) => (id === SUB ? PLACE : null),
  idSlug: (id: string) => id.split(".").at(-1),
  getContentIndex: () => ({}),
  getSubject: () => null,
}));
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
vi.mock("@/lib/server/utme/bank", () => ({ lineForQuestion: () => undefined, publicQuestions: () => ({ questions: [], passages: {} }) }));
vi.mock("@/lib/server/ssce/bank", () => ({ lineForQuestion: () => undefined, objectivePool: () => [], publicSsceQuestions: () => ({ questions: [], passages: {} }) }));
vi.mock("@/lib/server/utme/service", () => ({ todayIso: () => "2026-12-20", answeredSet: () => new Set(), buildToday: () => null }));

const { setEvidenceStore } = await import("@/lib/server/evidence/store");
const { submitAnswer } = await import("@/features/learning/server/answer-actions");
const { submitQuiz } = await import("@/features/quiz/server/actions");
const { answerPractice } = await import("@/features/utme/server/practice-actions");
const { answerObjective } = await import("@/features/ssce/server/practice-actions");

const NOTE = {
  id: MC,
  name: MISCONCEPTION.name,
  explanation: MISCONCEPTION.studentWording,
  remedies: [{ title: "Linear equations", href: "/learn/mathematics/algebra/linear-equations" }],
};

let written: EvidenceEvent[];

beforeEach(() => {
  written = [];
  setEvidenceStore({ append: (_id, events) => void written.push(...events), read: () => [], clear: () => {} });
  state.profile = { ...DEFAULT_STUDENT_PROFILE, onboarded: true, utme: { lineStats: {}, reviewQueue: [], planDays: {} } } as unknown as StudentProfile;
});

describe("misconception feedback after grading", () => {
  it("practice: names the mistake behind a mapped wrong option, without teacher-only fields", async () => {
    const result = await submitAnswer(MCQ.id, { optionId: "c" });
    if ("error" in result) throw new Error(result.error);
    expect(result.misconception).toEqual(NOTE);
    expect(JSON.stringify(result)).not.toContain("Teacher-only");
  });

  it("practice: says nothing for a right answer or an unmapped wrong one", async () => {
    for (const optionId of ["b", "a"]) {
      const result = await submitAnswer(MCQ.id, { optionId });
      if ("error" in result) throw new Error(result.error);
      expect(result.misconception).toBeUndefined();
    }
  });

  it("quiz review: only the wrongly answered, mapped question carries a note", async () => {
    const result = await submitQuiz([{ questionId: MCQ.id, answer: { optionId: "c" } }, { questionId: MCQ.id, answer: { optionId: "b" } }, { questionId: MCQ.id, answer: {} }]);
    if ("error" in result) throw new Error(result.error);
    expect(result.items.map((i) => i.misconception)).toEqual([NOTE, undefined, undefined]);
  });

  it.each([
    ["UTME", () => answerPractice(MCQ.id, "c")],
    ["WAEC/NECO", () => answerObjective(MCQ.id, "c")],
  ])("%s practice: the note comes with the graded answer", async (_name, answer) => {
    const result = await answer();
    if (!result.ok) throw new Error(result.message);
    expect(result.feedback.misconception).toEqual(NOTE);
  });
});

describe("confidence in exam-prep practice actions", () => {
  it.each([
    ["UTME", (c?: number) => answerPractice(MCQ.id, "b", c)],
    ["WAEC/NECO", (c?: number) => answerObjective(MCQ.id, "b", c)],
  ])("%s: a right guess counts for half, says so, and is logged with the rating", async (_name, answer) => {
    const result = await answer(1);
    if (!result.ok) throw new Error(result.message);
    expect(result.feedback.confidenceNote?.tone).toBe("guess");
    expect(state.profile.xp).toBe(10);
    expect(state.profile.mastery[SUB].returnBy).toBeDefined();
    expect(written).toEqual([expect.objectContaining({ k: "answer", conf: 1 })]);
  });

  it.each([
    ["UTME", (c?: number) => answerPractice(MCQ.id, "b", c)],
    ["WAEC/NECO", (c?: number) => answerObjective(MCQ.id, "b", c)],
  ])("%s: rejects a bad rating and records nothing", async (_name, answer) => {
    const result = await answer(4);
    expect(result).toEqual({ ok: false, message: "Confidence must be 1, 2 or 3." });
    expect(state.profile.mastery).toEqual({});
    expect(written).toEqual([]);
  });
});
