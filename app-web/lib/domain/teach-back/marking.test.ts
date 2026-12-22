import { describe, expect, it } from "vitest";
import { aiMarkingSchema, mergeMarking } from "./ai";
import { quickCheck } from "./quick-check";
import { applyErrors, combinedAnswer, coverage, earnsBadge, followUpQuestion, keepBest, missingIds, pickFollowUp, recordAttempt } from "./result";
import type { Marking, TeachBackSpec } from "./types";

const spec: TeachBackSpec = {
  subtopicId: "sec.biology.plants.photosynthesis",
  prompt: "Explain how a green plant makes its food.",
  source: "content",
  points: [
    { id: "kp1", text: "Light energy is absorbed by chlorophyll", accept: ["chlorophyll", "light energy", "sunlight"] },
    { id: "kp2", text: "Carbon dioxide enters the leaf through the stomata", ask: "How does carbon dioxide get into the leaf?", accept: ["carbon dioxide", "co2", "stomata"] },
    { id: "kp3", text: "Water is taken up by the roots", accept: ["water"] },
    { id: "kp4", text: "Glucose is made and oxygen is given off as a by-product", accept: ["glucose", "sugar"] },
  ],
  errors: [{ text: "Plants get food from the soil", detect: ["food from the soil"], correction: "Plants make their own food in the leaves; the soil gives water and minerals.", keyPoint: "kp4" }],
};

describe("quick check", () => {
  it("marks points covered when an accepted phrase appears, with the sentence as evidence", () => {
    const m = quickCheck(spec, "The leaf uses sunlight. Water comes up from the roots.");
    expect(m.mode).toBe("quick");
    expect(m.points.map((p) => p.status)).toEqual(["covered", "missing", "covered", "missing"]);
    expect(m.points[0]!.evidence).toBe("The leaf uses sunlight.");
  });

  it("does not count negated phrases", () => {
    const m = quickCheck(spec, "The light is not absorbed by chlorophyll.");
    expect(m.points[0]!.status).toBe("missing");
  });

  it("detects a common error, but not when the student denies it", () => {
    expect(quickCheck(spec, "Plants get their food from the soil.").incorrect).toHaveLength(1);
    const wrong = quickCheck(spec, "A plant takes food from the soil through its roots.");
    expect(wrong.incorrect).toEqual([{ text: "A plant takes food from the soil through its roots.", correction: spec.errors[0]!.correction, keyPoint: "kp4" }]);
    expect(quickCheck(spec, "A plant does not take food from the soil.").incorrect).toHaveLength(0);
  });

  it("cannot mark points with no phrases (objective-based)", () => {
    const m = quickCheck({ points: [{ id: "kp1", text: "Solve equations", accept: [] }], errors: [] }, "I solve equations");
    expect(m.points[0]!.status).toBe("missing");
  });
});

describe("merging AI marking", () => {
  const answer = "Chlorophyll in the leaf traps light. Water comes from the roots. The plant makes sugar.";
  const baseline = quickCheck(spec, answer);

  it("downgrades a covered point whose quote is not in the answer", () => {
    const ai = aiMarkingSchema.parse({
      points: [
        { id: "kp1", status: "covered", quote: "Chlorophyll in the leaf traps light" },
        { id: "kp2", status: "covered", quote: "CO2 goes in through stomata" },
        { id: "kp3", status: "Covered", quote: "water comes from the roots" },
        { id: "kp4", status: "partly", quote: "makes sugar" },
      ],
      incorrect: [],
    });
    const merged = mergeMarking(spec, answer, baseline, ai);
    expect(merged.mode).toBe("ai");
    expect(merged.points.map((p) => p.status)).toEqual(["covered", "partly", "covered", "partly"]);
    expect(merged.points[1]!.evidence).toBeUndefined();
  });

  it("keeps a quick-check hit as partly when the model says missing, and falls back for points it skipped", () => {
    const ai = aiMarkingSchema.parse({ points: [{ id: "kp1", status: "missing" }], incorrect: [] });
    const merged = mergeMarking(spec, answer, baseline, ai);
    expect(merged.points[0]!.status).toBe("partly");
    expect(merged.points[2]).toEqual(baseline.points[2]);
  });

  it("drops incorrect statements the student did not write and keeps written common errors", () => {
    const wrongAnswer = `${answer} It takes food from the soil.`;
    const ai = aiMarkingSchema.parse({
      points: [{ id: "kp1", status: "covered", quote: "traps light" }],
      incorrect: [
        { quote: "the sun is a plant", correction: "It is not.", keyPoint: "kp1" },
        { quote: "makes sugar", correction: "It makes glucose, a sugar, and gives off oxygen.", keyPoint: "kp9" },
      ],
    });
    const merged = mergeMarking(spec, wrongAnswer, quickCheck(spec, wrongAnswer), ai);
    expect(merged.incorrect).toEqual([
      { text: "makes sugar", correction: "It makes glucose, a sugar, and gives off oxygen." },
      { text: "It takes food from the soil.", correction: spec.errors[0]!.correction, keyPoint: "kp4" },
    ]);
  });

  it("drops corrections the model's own claim-by-claim check does not support", () => {
    const reply = (verdict: string) =>
      aiMarkingSchema.parse({ statements: [{ said: "makes sugar", verdict }], points: [{ id: "kp4", status: "covered" }], incorrect: [{ quote: "makes sugar", correction: "It is glucose.", keyPoint: "kp4" }] });
    expect(mergeMarking(spec, answer, baseline, reply("True")).incorrect).toEqual([]);
    expect(mergeMarking(spec, answer, baseline, reply("false")).incorrect).toHaveLength(1);
  });

  it("rejects a reply in the wrong shape", () => {
    expect(aiMarkingSchema.safeParse({ points: [{ id: "kp1", status: "great" }] }).success).toBe(false);
    expect(aiMarkingSchema.safeParse({ score: 80 }).success).toBe(false);
  });
});

describe("coverage", () => {
  it("counts covered as 1 and partly as a half, rounded", () => {
    expect(coverage([{ status: "covered" }, { status: "partly" }, { status: "missing" }, { status: "missing" }])).toBe(38);
    expect(coverage([{ status: "covered" }, { status: "covered" }, { status: "covered" }])).toBe(100);
    expect(coverage([])).toBe(0);
  });

  it("a point with a wrong statement tied to it is only partly explained", () => {
    const m: Marking = { mode: "quick", points: [{ id: "kp4", status: "covered" }, { id: "kp1", status: "covered" }], incorrect: [{ text: "x", correction: "y", keyPoint: "kp4" }] };
    expect(applyErrors(m).points.map((p) => p.status)).toEqual(["partly", "covered"]);
  });
});

describe("badge", () => {
  const full: Marking = { mode: "quick", points: [{ id: "kp1", status: "covered" }, { id: "kp2", status: "covered" }, { id: "kp3", status: "covered" }, { id: "kp4", status: "partly" }], incorrect: [] };
  const sub = spec.subtopicId;

  it("needs 80% coverage and no incorrect statements", () => {
    expect(earnsBadge(full)).toBe(true); // 88%
    expect(earnsBadge({ ...full, incorrect: [{ text: "a", correction: "b" }] })).toBe(false);
    expect(earnsBadge({ ...full, points: full.points.slice(0, 2).concat([{ id: "kp3", status: "missing" }]) })).toBe(false);
  });

  it("is earned once per subtopic, and best only rises", () => {
    const first = recordAttempt(undefined, sub, full, "2026-12-01");
    expect(first.newBadge).toBe(true);
    expect(first.record).toEqual({ best: 88, badgeOn: "2026-12-01", lastOn: "2026-12-01" });
    const weaker: Marking = { ...full, points: full.points.map((p) => ({ ...p, status: "missing" as const })) };
    const second = recordAttempt(first.state, sub, weaker, "2026-12-05");
    expect(second.newBadge).toBe(false);
    expect(second.record).toEqual({ best: 88, badgeOn: "2026-12-01", lastOn: "2026-12-05" });
    expect(recordAttempt(second.state, sub, full, "2026-12-06").newBadge).toBe(false);
  });

  it("keeps other subtopics untouched", () => {
    const state = { other: { best: 40, lastOn: "2026-11-01" } };
    expect(recordAttempt(state, sub, full, "2026-12-01").state.other).toEqual(state.other);
  });
});

describe("follow-up", () => {
  it("goes to a missing point before a partly one, the largest first", () => {
    const pick = pickFollowUp(spec.points, [
      { id: "kp1", status: "partly" },
      { id: "kp2", status: "missing" },
      { id: "kp3", status: "missing" },
      { id: "kp4", status: "covered" },
    ]);
    expect(pick?.id).toBe("kp2");
  });

  it("is null when everything is covered", () => {
    expect(pickFollowUp(spec.points, spec.points.map((p) => ({ id: p.id, status: "covered" as const })))).toBeNull();
  });

  it("uses the written question, then the model's, then a plain one", () => {
    expect(followUpQuestion(spec.points[1]!, "model?")).toBe("How does carbon dioxide get into the leaf?");
    expect(followUpQuestion(spec.points[0]!, "What absorbs the light?")).toBe("What absorbs the light?");
    expect(followUpQuestion(spec.points[0]!)).toContain("Light energy is absorbed by chlorophyll");
  });

  it("marks the follow-up together with the first answer, so coverage can only grow", () => {
    const first = "Sunlight is used.";
    const both = combinedAnswer(first, "Carbon dioxide goes in through the stomata.");
    expect(coverage(quickCheck(spec, both).points)).toBeGreaterThan(coverage(quickCheck(spec, first).points));
    expect(missingIds(quickCheck(spec, both).points)).toEqual(["kp3", "kp4"]);
  });
});

describe("keepBest", () => {
  it("keeps each point's better result and the new marking's errors", () => {
    const before: Marking = { mode: "ai", points: [{ id: "kp1", status: "covered", evidence: "a" }, { id: "kp2", status: "missing" }], incorrect: [] };
    const after: Marking = { mode: "quick", points: [{ id: "kp1", status: "partly" }, { id: "kp2", status: "covered", evidence: "b" }], incorrect: [{ text: "x", correction: "y" }] };
    expect(keepBest(before, after)).toEqual({
      mode: "quick",
      points: [{ id: "kp1", status: "covered", evidence: "a" }, { id: "kp2", status: "covered", evidence: "b" }],
      incorrect: [{ text: "x", correction: "y" }],
    });
  });
});
