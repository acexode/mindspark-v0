import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { MeasurementLab } from "@/lib/content/lab-schema";
import { loadLabs } from "@/lib/content/labs-load";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { markLab } from "@/lib/domain/labs/finish";
import { checkReadings } from "@/lib/domain/labs/readings";
import { labStateOf, startLab, withAnalysis, withPrediction, withReadings } from "@/lib/domain/labs/state";
import { DEFAULT_STUDENT_PROFILE, type StudentProfile } from "@/lib/domain/student/types";
import { carefulRows } from "@/tests/helpers/lab-student";
import { applyLabResult } from "./record";

vi.mock("server-only", () => ({}));

const titration = loadLabs(path.join(process.cwd(), "content")).labs.find((l) => l.setup.engine === "titration") as MeasurementLab;

/** The server marking path end to end, without the request: start, predict, check readings, analyse, mark, record. */
function finishedProfile(goodConclusions: boolean): { profile: StudentProfile; events: EvidenceEvent[]; passed: boolean } {
  const seed = 4242;
  const rows = carefulRows(titration, seed);
  const check = checkReadings(titration, seed, rows);
  let labs = startLab(labStateOf(DEFAULT_STUDENT_PROFILE), titration.id, seed, "2026-12-21T09:00:00.000Z");
  labs = withPrediction(labs, titration.id, "c", true);
  labs = withReadings(labs, titration.id, rows, check);
  labs = withAnalysis(labs, titration.id, "meanTitre", { value: 1, ok: goodConclusions, tries: 2 });
  if (goodConclusions) labs = withAnalysis(labs, titration.id, "concentration", { value: 1, ok: true, tries: 1 });
  const profile: StudentProfile = { ...DEFAULT_STUDENT_PROFILE, labs };
  const answers = goodConclusions
    ? { c1: { answer: "b" }, c2: { answer: "Water would dilute the acid.", awarded: [0, 1, 2, 3] }, c3: { answer: "36.5 times the concentration.", awarded: [0, 1, 2] } }
    : { c1: { answer: "a" } };
  const result = markLab(titration, labs.active[titration.id], answers, "self", "2026-12-21T09:40:00.000Z");
  const events: EvidenceEvent[] = [];
  return { profile: applyLabResult(profile, titration, result.attempt, result.passed, "2026-12-21", events), events, passed: result.passed };
}

describe("applyLabResult", () => {
  it("counts a passed experiment towards every linked subtopic, with one lab evidence event each", () => {
    const { profile, events, passed } = finishedProfile(true);
    expect(passed).toBe(true);
    for (const subtopicId of titration.subtopicIds) {
      expect(profile.mastery[subtopicId]?.score).toBeGreaterThan(0);
    }
    expect(events).toHaveLength(titration.subtopicIds.length);
    expect(events.every((e) => e.k === "answer" && e.src === "lab" && e.q === titration.id && e.ok)).toBe(true);
    expect(profile.xp).toBeGreaterThan(0);
  });

  it("keeps the attempt, clears the bench, and leaves question coverage and the notebook alone", () => {
    const { profile } = finishedProfile(true);
    expect(profile.labs?.active[titration.id]).toBeUndefined();
    expect(profile.labs?.attempts[0]).toMatchObject({ labId: titration.id, seed: 4242, percent: 93, method: "self", predictionCorrect: true });
    expect(profile.answeredQuestionIds).toEqual(DEFAULT_STUDENT_PROFILE.answeredQuestionIds);
    expect(profile.mistakes).toEqual(DEFAULT_STUDENT_PROFILE.mistakes);
  });

  it("records a weak experiment as not yet right", () => {
    const { profile, events, passed } = finishedProfile(false);
    expect(passed).toBe(false);
    expect(events.every((e) => e.k === "answer" && !e.ok)).toBe(true);
    expect(profile.labs?.attempts[0].percent).toBeLessThan(60);
  });
});
