import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Question } from "@/lib/content/schema";
import { DEFAULT_STUDENT_PROFILE, type StudentProfile } from "@/lib/domain/student/types";

/** A drill's score is what the server marked while the drill was open. The browser names the drill and its pace, no more. */
const PHYSICS = "sec.physics";
const SUB = "sec.physics.motion.velocity";
const QUESTIONS = Array.from({ length: 10 }, (_, i) => ({
  id: `${SUB}.q${String(i + 1).padStart(3, "0")}`, subtopicId: SUB, type: "mcq", difficulty: 2, stem: "?", explanation: "Because.", correctOptionId: "a",
  options: ["a", "b", "c", "d"].map((id) => ({ id, text: id })), examMeta: { board: "JAMB" },
})) as unknown as Question[];
const state = vi.hoisted(() => ({ profile: null as unknown as StudentProfile }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/content/loader", () => ({ getQuestionById: (id: string) => QUESTIONS.find((q) => q.id === id) ?? null, getContentIndex: () => ({}), getSubject: () => null }));
vi.mock("@/lib/server/profile/store", () => ({ updateProfile: async (fn: (p: StudentProfile) => StudentProfile) => (state.profile = fn(state.profile)), readProfile: async () => state.profile }));
vi.mock("@/lib/server/evidence/store", () => ({ logEvidence: async () => {} }));
vi.mock("@/lib/server/misconceptions/record", () => ({ recordMisconceptions: async () => {} }));
vi.mock("@/lib/server/exams/feedback", () => ({ examPracticeFeedback: (_q: Question, right: string, chosen: string) => ({ correct: right === chosen, correctOptionId: right }) }));
const access = async () => ({ ok: true, profileId: "p", profile: state.profile });
vi.mock("@/lib/server/utme/access", () => ({ utmeAccess: access }));
vi.mock("@/lib/server/ssce/access", () => ({ ssceAccess: access }));
const publicSet = (ids: string[]) => ({ questions: ids.map((id) => ({ id })), passages: {} });
vi.mock("@/lib/server/utme/bank", () => ({ subjectPool: () => QUESTIONS, publicQuestions: publicSet, lineForQuestion: () => undefined }));
vi.mock("@/lib/server/ssce/bank", () => ({ objectivePool: () => QUESTIONS, publicSsceQuestions: publicSet, lineForQuestion: () => undefined }));
vi.mock("@/lib/server/utme/coach", () => ({ utmePacingDrill: async () => null }));
vi.mock("@/lib/server/utme/service", () => ({ todayIso: () => "2026-12-20", buildToday: () => null, answeredSet: () => new Set() }));

const drill = await import("@/features/exam-coach/server/drill-actions");
const { answerPractice } = await import("@/features/utme/server/practice-actions");

beforeEach(() => {
  state.profile = {
    ...DEFAULT_STUDENT_PROFILE,
    utme: { subjectIds: [PHYSICS], examDate: "2027-05-01", minutesPerDay: { weekday: 30, weekend: 60 }, setupAt: "2026-01-01", lineStats: {}, mocks: [], reviewQueue: [], planDays: {} },
  } as StudentProfile;
});

const EXAMS = [
  { name: "UTME", open: drill.openUtmeDrill, answer: drill.answerUtmeDrill, finish: drill.finishUtmeDrill, of: () => state.profile.utme },
  { name: "WAEC/NECO", open: drill.openSsceDrill, answer: drill.answerSsceDrill, finish: drill.finishSsceDrill, of: () => state.profile.ssce },
] as const;

describe.each(EXAMS)("a $name drill", ({ open, answer, finish, of }) => {
  it("is kept with the score the server counted", async () => {
    const opened = await open(PHYSICS);
    if (!opened.ok) throw new Error(opened.message);
    for (const [i, q] of opened.set.questions.entries()) await answer(opened.drillId, q.id, i < 8 ? "a" : "b");
    // A second go at a missed question is ordinary practice, not another chance at the score.
    await answer(opened.drillId, opened.set.questions[9]!.id, "a");
    expect(await finish(opened.drillId, 40)).toEqual({ ok: true });
    expect(of()?.drills).toEqual([{ on: expect.any(String), subjectId: PHYSICS, seconds: 40, right: 8, of: 10 }]);
    expect(of()?.openDrills).toEqual([]);
    expect(await finish(opened.drillId, 40)).toEqual({ ok: false });
    expect(of()?.drills).toHaveLength(1);
  });

  it("is not kept before every question is answered, or for a drill nobody opened", async () => {
    const opened = await open(PHYSICS);
    if (!opened.ok) throw new Error(opened.message);
    await answer(opened.drillId, opened.set.questions[0]!.id, "a");
    expect(await finish(opened.drillId, 40)).toEqual({ ok: false });
    expect(await finish("made-up", 40)).toEqual({ ok: false });
    expect(of()?.drills ?? []).toEqual([]);
  });
});

it("ordinary practice on a question of an open drill does not touch its score", async () => {
  const opened = await drill.openUtmeDrill(PHYSICS);
  if (!opened.ok) throw new Error(opened.message);
  await answerPractice(opened.set.questions[0]!.id, "a");
  expect(state.profile.utme?.openDrills?.[0]?.marks).toEqual({});
});
