import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Question } from "@/lib/content/schema";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { DEFAULT_STUDENT_PROFILE, type StudentProfile } from "@/lib/domain/student/types";

/**
 * Misconception detection through the real actions: wrong answers at the choke points become hits, two different
 * questions make it suspected (logged), the check confirms it, and a follow-up moves it on. Content, profile and
 * evidence stores are in-memory fakes; the clock is the real one.
 */
const PROFILE_ID = "1b7a2c3d-0000-4000-8000-000000000007";
const SUB = "sec.mathematics.algebra.expansion";
const MC = "sec.mathematics.mc.square-of-sum";
const OTHER_MC = "sec.mathematics.mc.sign-dropped";
const mcq = (n: number, map: Record<string, string> = { c: MC }) =>
  ({
    id: `${SUB}.q00${n}`, subtopicId: SUB, type: "mcq", difficulty: 2, stem: `Question ${n}`, explanation: "Expand the whole bracket.",
    correctOptionId: "a", options: ["a", "b", "c", "d"].map((id) => ({ id, text: id })), optionMisconceptions: map,
  }) as unknown as Question;
const BANK = [mcq(1), mcq(2), mcq(3), mcq(4), mcq(5, { c: MC, d: OTHER_MC }), mcq(6, {})];
const QUESTIONS = new Map(BANK.map((q) => [q.id, q]));
const MISCONCEPTION = {
  id: MC, name: "Squaring a sum term by term", description: "Writes (a+b)^2 as a^2+b^2, losing the middle term entirely.",
  studentWording: "You sometimes square each term in a bracket separately.", subtopicIds: [SUB],
  remedy: { lessonIds: [], probeQuestionIds: [`${SUB}.q005`, `${SUB}.q004`, `${SUB}.q003`] },
};

const state = vi.hoisted(() => ({ profile: null as unknown as StudentProfile }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/content/loader", () => ({
  getQuestionById: (id: string) => QUESTIONS.get(id) ?? null,
  getQuestions: (sub: string) => (sub === SUB ? BANK : []),
  getMisconception: (id: string) => (id === MC ? MISCONCEPTION : null),
  getSubtopic: () => null,
  getSubject: () => null,
  getLesson: () => null,
  getWorkedExample: () => null,
  getWorkedExamples: () => [],
  idSlug: (id: string) => id.split(".").at(-1),
  getContentIndex: () => ({}),
}));
vi.mock("@/lib/server/profile/store", () => ({
  readProfile: async () => state.profile,
  readProfileOrDefault: async () => state.profile,
  updateProfile: async (fn: (p: StudentProfile) => StudentProfile) => (state.profile = fn(state.profile)),
  currentSessionId: async () => PROFILE_ID,
}));

const { setEvidenceStore } = await import("@/lib/server/evidence/store");
const { submitAnswer } = await import("@/features/learning/server/answer-actions");
const { submitQuiz } = await import("@/features/quiz/server/actions");
const actions = await import("@/features/mistakes/server/pattern-actions");
const { localDate } = await import("@/lib/domain/student/activity");
const { addDays } = await import("@/lib/domain/planner/dates");

let written: EvidenceEvent[];
const statusEvents = () => written.filter((e) => e.k === "misconception");
const stored = () => state.profile.misconceptions?.[MC];

beforeEach(() => {
  written = [];
  setEvidenceStore({ append: (_id, events) => void written.push(...events), read: () => [], clear: () => {} });
  state.profile = { ...DEFAULT_STUDENT_PROFILE, onboarded: true } as StudentProfile;
});

describe("misconception detection through the answer choke points", () => {
  it("a right answer, or a wrong one that maps nowhere, records nothing", async () => {
    await submitAnswer(`${SUB}.q001`, { optionId: "a" });
    await submitAnswer(`${SUB}.q001`, { optionId: "b" });
    expect(state.profile.misconceptions).toBeUndefined();
  });

  it("practice then a quiz: two different questions make it suspected, logged after the answer events", async () => {
    await submitAnswer(`${SUB}.q001`, { optionId: "c" });
    expect(stored()?.status).toBe("noticed");
    expect(statusEvents()).toEqual([]);
    await submitQuiz([{ questionId: `${SUB}.q002`, answer: { optionId: "c" } }]);
    expect(stored()?.status).toBe("suspected");
    expect(statusEvents()).toEqual([expect.objectContaining({ id: MC, status: "suspected" })]);
    expect(written.findIndex((e) => e.k === "misconception")).toBeGreaterThan(written.findIndex((e) => e.k === "answer" && e.q === `${SUB}.q002`));
    expect((await actions.pendingPatternCard())?.pattern).toMatchObject({ id: MC, wording: MISCONCEPTION.studentWording });
  });

  it("one very-sure hit is enough", async () => {
    await submitAnswer(`${SUB}.q001`, { optionId: "c" }, { confidence: 3 });
    expect(stored()?.status).toBe("suspected");
  });

  it("the check: catalogue probes first, never the triggers; two pattern answers confirm it; answer notes held back", async () => {
    await submitAnswer(`${SUB}.q001`, { optionId: "c" });
    await submitAnswer(`${SUB}.q002`, { optionId: "c" });
    expect(await actions.startPatternCheck(MC)).toEqual({ ok: true });
    expect(stored()?.check?.questionIds).toEqual([`${SUB}.q005`, `${SUB}.q004`, `${SUB}.q003`]);

    expect(await actions.answerPatternProbe(MC, `${SUB}.q001`, { optionId: "c" })).toEqual({ error: "This question is not part of the check." });
    const first = await actions.answerPatternProbe(MC, `${SUB}.q005`, { optionId: "d" }); // wrong, but another mistake
    expect(first).toMatchObject({ correct: false, patternCheck: { answered: 1, total: 3, verdict: null } });
    expect("misconception" in first && first.misconception).toBeFalsy();
    await actions.answerPatternProbe(MC, `${SUB}.q004`, { optionId: "c" });
    const last = await actions.answerPatternProbe(MC, `${SUB}.q003`, { optionId: "c" });
    expect(last).toMatchObject({ patternCheck: { answered: 3, total: 3, verdict: "confirmed" }, patternReason: "2 of the 3 check questions went wrong in exactly this way." });
    expect(stored()).toMatchObject({ status: "confirmed", nextCheckOn: addDays(localDate(), 3) });
    expect(statusEvents().map((e) => "status" in e && e.status)).toEqual(["suspected", "confirmed"]);
  });

  it("a false alarm is dismissed; the fix and a due follow-up move a confirmed one on", async () => {
    await submitAnswer(`${SUB}.q001`, { optionId: "c" });
    await submitAnswer(`${SUB}.q002`, { optionId: "c" });
    await actions.startPatternCheck(MC);
    for (const q of ["q005", "q004", "q003"]) await actions.answerPatternProbe(MC, `${SUB}.${q}`, { optionId: "a" });
    expect(stored()?.status).toBe("dismissed");

    state.profile = {
      ...state.profile,
      misconceptions: { [MC]: { status: "confirmed", hits: [], since: addDays(localDate(), -3), reason: "r", nextCheckOn: addDays(localDate(), 1), rightInARow: 0 } },
    };
    expect(await actions.answerPatternFollowUp(MC, `${SUB}.q001`, { optionId: "a" })).toMatchObject({ correct: true });
    expect(stored()?.rightInARow).toBe(0); // not due yet: graded as practice, the pattern is untouched
    expect((await actions.finishFixIt(MC)).ok).toBe(true);
    state.profile.misconceptions![MC]!.nextCheckOn = localDate();
    expect(await actions.answerPatternFollowUp(MC, `${SUB}.q001`, { optionId: "a" })).toMatchObject({ followUp: "progress" });
    expect(stored()).toMatchObject({ status: "confirmed", rightInARow: 1 });
    expect(await actions.answerPatternFollowUp(MC, `${SUB}.q006`, { optionId: "a" })).toEqual({ error: "This question is not a follow-up for this pattern." });
  });
});
