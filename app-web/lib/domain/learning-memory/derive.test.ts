import { describe, expect, it } from "vitest";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { deriveMemory, hasLearningFacts, isEmptyMemory, onboardingGoalText, type MemoryProfile } from "./derive";
import { forgetEverything, hideFact } from "./edit";
import { factKey } from "./keys";
import type { MemoryCatalogue } from "./types";

const SUB = "sec.mathematics.algebra.linear-equations";
const OTHER = "sec.mathematics.algebra.quadratic-equations";
const MC = "sec.mathematics.mc.sign-change";

const catalogue: MemoryCatalogue = {
  subtopicName: (id) => ({ [SUB]: "Linear equations", [OTHER]: "Quadratic equations" })[id] ?? null,
  misconceptionName: (id) => (id === MC ? "Not changing the sign when moving a term across =" : null),
  misconceptionFor: (_q, opt) => (opt === "b" ? MC : null),
  keyPointText: (sub, id) => (sub === SUB ? ({ kp1: "Do the same to both sides", kp2: "Check by substituting" })[id] ?? null : null),
};

const profile = (over: Partial<MemoryProfile> = {}): MemoryProfile => ({
  mastery: {},
  goal: "exam",
  examTargets: ["JAMB", "WAEC"],
  educationLevel: "secondary",
  ...over,
});

let n = 0;
const at = (day: string, hour = 10, minute = 0) => `${day}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00.000Z`;
const answer = (day: string, ok: boolean, extra: Partial<Extract<EvidenceEvent, { k: "answer" }>> = {}, sub = SUB, hour = 10): EvidenceEvent => ({
  k: "answer",
  at: at(day, hour, n % 60),
  q: `${sub}.q${++n}`,
  sub,
  ok,
  src: "practice",
  ...extra,
});

const TODAY = "2026-12-21";

describe("deriveMemory", () => {
  it("starts with onboarding's goal and nothing learned", () => {
    const memory = deriveMemory(profile(), [], TODAY, catalogue);
    expect(memory.goals).toEqual([expect.objectContaining({ id: "onboarding", text: "Prepare for JAMB and WAEC", fromOnboarding: true })]);
    expect(hasLearningFacts(memory)).toBe(false);
    expect(isEmptyMemory(memory)).toBe(false);
  });

  it("words onboarding goals for each choice and level", () => {
    expect(onboardingGoalText({ goal: "exam", examTargets: ["none"], educationLevel: "secondary" })).toBe("Prepare for my exams");
    expect(onboardingGoalText({ goal: "school", examTargets: [], educationLevel: "undergraduate" })).toBe("Do better in my courses");
  });

  it("remembers a struggle after three wrong among the recent answers", () => {
    const events = [answer("2026-12-15", false), answer("2026-12-15", true), answer("2026-12-16", false), answer("2026-12-16", false)];
    const [struggle] = deriveMemory(profile(), events, TODAY, catalogue).struggles;
    expect(struggle).toEqual({ subtopicId: SUB, name: "Linear equations", since: "2026-12-15", reason: "3 of your last 4 answers here were wrong" });
  });

  it("drops a struggle once the student gets two right in a row", () => {
    const events = [answer("2026-12-15", false), answer("2026-12-15", false), answer("2026-12-16", false), answer("2026-12-17", true), answer("2026-12-17", true)];
    expect(deriveMemory(profile(), events, TODAY, catalogue).struggles).toEqual([]);
  });

  it("ignores answers older than the 30-day window", () => {
    const events = [answer("2026-10-01", false), answer("2026-10-01", false), answer("2026-10-02", false)];
    expect(deriveMemory(profile(), events, TODAY, catalogue).struggles).toEqual([]);
  });

  it("falls back to low mastery after repeated practice", () => {
    const mastery = { [OTHER]: { subtopicId: OTHER, score: 30, state: "developing" as const, evidenceCount: 9, lastPractisedAt: at("2026-12-10") } };
    expect(deriveMemory(profile({ mastery }), [], TODAY, catalogue).struggles[0]?.reason).toBe("still under 40% mastery after 9 answers");
  });

  it("needs a mistake pattern on two different questions before remembering it", () => {
    const once = [answer("2026-12-18", false, { opt: "b" })];
    expect(deriveMemory(profile(), once, TODAY, catalogue).misconceptions).toEqual([]);
    const twice = [...once, answer("2026-12-19", false, { opt: "b" })];
    expect(deriveMemory(profile(), twice, TODAY, catalogue).misconceptions).toEqual([{ id: MC, name: "Not changing the sign when moving a term across =", on: "2026-12-19" }]);
  });

  it("forgets a mistake pattern the check marked resolved", () => {
    const events: EvidenceEvent[] = [
      answer("2026-12-18", false, { opt: "b" }),
      answer("2026-12-19", false, { opt: "b" }),
      { k: "misconception", at: at("2026-12-20"), id: MC, status: "resolved" },
    ];
    expect(deriveMemory(profile(), events, TODAY, catalogue).misconceptions).toEqual([]);
  });

  it("reads the misconception check's status where there is one, instead of inferring", () => {
    const twice = [answer("2026-12-18", false, { opt: "b" }), answer("2026-12-19", false, { opt: "b" })];
    const state = (status: "noticed" | "suspected" | "confirmed" | "dismissed" | "resolved", since = "2026-12-19") => ({
      [MC]: { status, hits: [{ q: "x", on: "2026-12-19" }], since, reason: "r" },
    });
    // Dismissed or resolved by the check: not remembered, whatever the answers say. A single slip is not a pattern.
    for (const status of ["dismissed", "resolved", "noticed"] as const) {
      expect(deriveMemory(profile({ misconceptions: state(status) }), twice, TODAY, catalogue).misconceptions).toEqual([]);
    }
    // Confirmed: remembered even with no answers in the window, dated by its latest news.
    expect(deriveMemory(profile({ misconceptions: state("confirmed", "2026-12-20") }), [], TODAY, catalogue).misconceptions).toEqual([
      { id: MC, name: "Not changing the sign when moving a term across =", on: "2026-12-20" },
    ]);
    // Dismissed by an event in the log (no stored state): forgotten like a resolved one.
    const events: EvidenceEvent[] = [...twice, { k: "misconception", at: at("2026-12-20"), id: MC, status: "dismissed" }];
    expect(deriveMemory(profile(), events, TODAY, catalogue).misconceptions).toEqual([]);
  });

  it("credits a tutor strategy only when a right answer follows soon on the same subtopic", () => {
    const events: EvidenceEvent[] = [
      { k: "tutor", at: at("2026-12-19", 9), sub: SUB, mode: "analogy" },
      answer("2026-12-19", true, {}, SUB, 10),
      { k: "tutor", at: at("2026-12-19", 9), sub: OTHER, mode: "hint" },
      answer("2026-12-19", true, {}, OTHER, 14),
      { k: "tutor", at: at("2026-12-19", 9), sub: OTHER, mode: "explain" },
    ];
    expect(deriveMemory(profile(), events, TODAY, catalogue).whatHelped).toEqual([{ subtopicId: SUB, name: "Linear equations", strategy: "analogy", on: "2026-12-19" }]);
  });

  it("counts a worked example gone through to the end, with the same two hours", () => {
    const walked = (hour: number, act: "predict" | "end" = "end"): EvidenceEvent => ({ k: "worked-example", at: at("2026-12-19", hour), sub: SUB, ex: `${SUB}.we01`, act });
    const right = (hour: number): EvidenceEvent => ({ ...answer("2026-12-19", true), at: at("2026-12-19", hour) });
    const helped = (events: EvidenceEvent[]) => deriveMemory(profile(), events, TODAY, catalogue).whatHelped;
    expect(helped([walked(9), right(10)])).toEqual([{ subtopicId: SUB, name: "Linear equations", strategy: "worked-example", on: "2026-12-19" }]);
    expect(helped([walked(9), right(12)])).toEqual([]);
    expect(helped([walked(9, "predict"), right(10)])).toEqual([]);
  });

  it("keeps key points missed in Teach Me Back until a full explanation", () => {
    const missed: EvidenceEvent = { k: "teachback", at: at("2026-12-18"), sub: SUB, score: 50, missing: ["kp2", "kp9"] };
    expect(deriveMemory(profile(), [missed], TODAY, catalogue).stillToExplain).toEqual([
      { subtopicId: SUB, name: "Linear equations", points: ["Check by substituting"], coverage: 50, on: "2026-12-18" },
    ]);
    const full: EvidenceEvent = { k: "teachback", at: at("2026-12-19"), sub: SUB, score: 100, missing: [] };
    expect(deriveMemory(profile(), [missed, full], TODAY, catalogue).stillToExplain).toEqual([]);
  });

  it("describes the last day of study by the subtopic most of it went on", () => {
    const events = [
      answer("2026-12-10", true, {}, OTHER),
      answer("2026-12-17", false, { opt: "b" }),
      answer("2026-12-17", true),
      answer("2026-12-17", false),
      { k: "lesson", at: at("2026-12-17", 11), sub: OTHER } as EvidenceEvent,
    ];
    expect(deriveMemory(profile(), events, TODAY, catalogue).lastSession).toEqual({
      on: "2026-12-17",
      subtopicId: SUB,
      name: "Linear equations",
      note: "You answered 3 questions and got 1 right.",
      tricky: "not changing the sign when moving a term across =",
    });
  });

  it("names a missed key point as the tricky part of a Teach Me Back session", () => {
    const events: EvidenceEvent[] = [{ k: "teachback", at: at("2026-12-17"), sub: SUB, score: 50, missing: ["kp1"] }];
    expect(deriveMemory(profile(), events, TODAY, catalogue).lastSession).toMatchObject({
      note: "You explained it in your own words and covered 50% of the key points.",
      tricky: "do the same to both sides",
    });
  });

  it("never brings back a hidden fact", () => {
    const events = [answer("2026-12-15", false, { opt: "b" }), answer("2026-12-16", false, { opt: "b" }), answer("2026-12-16", false)];
    let memory = deriveMemory(profile(), events, TODAY, catalogue);
    expect(memory.struggles).toHaveLength(1);
    expect(memory.misconceptions).toHaveLength(1);
    let stored = hideFact(undefined, factKey.struggle(SUB));
    stored = hideFact(stored, factKey.misconception(MC));
    stored = hideFact(stored, factKey.lastSession(SUB, "2026-12-16"));
    stored = hideFact(stored, factKey.onboardingGoal());
    const more = [...events, answer("2026-12-17", false), answer("2026-12-17", false, { opt: "b" })];
    memory = deriveMemory(profile({ memory: stored }), more, TODAY, catalogue);
    expect(memory.struggles).toEqual([]);
    expect(memory.misconceptions).toEqual([]);
    expect(memory.goals).toEqual([]);
    // A new session is a new fact: removing one day's note does not silence the next.
    expect(memory.lastSession?.on).toBe("2026-12-17");
  });

  it("reads nothing from before Forget everything", () => {
    const events = [answer("2026-12-15", false), answer("2026-12-15", false), answer("2026-12-16", false)];
    const memory = deriveMemory(profile({ memory: forgetEverything(at("2026-12-20")) }), events, TODAY, catalogue);
    expect(isEmptyMemory(memory)).toBe(true);
  });

  it("drops facts the content can no longer name", () => {
    const ghost = "sec.mathematics.gone.ghost";
    const events = [answer("2026-12-15", false, {}, ghost), answer("2026-12-15", false, {}, ghost), answer("2026-12-16", false, {}, ghost)];
    const memory = deriveMemory(profile(), events, TODAY, catalogue);
    expect(memory.struggles).toEqual([]);
    expect(memory.lastSession).toBeUndefined();
  });
});
