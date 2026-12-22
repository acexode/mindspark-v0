import { describe, expect, it } from "vitest";
import { challengeSchema, type Challenge } from "@/lib/content/challenge-schema";
import { answerProblem, markOrder, markStage, stageMarks } from "./grade";
import { revealStage, toPublicChallenge } from "./public";
import { challengeXp, conceptResults, scoreAttempt } from "./scoring";
import { allSettled, currentStageIndex, emptyChallengeState, finishChallenge, stageProblem, stageRecord, startChallenge, totals, withExplanation, withHint, withOutcome } from "./state";

const SUB = "sec.mathematics.mensuration.perimeter-and-area";
const SUB2 = "sec.mathematics.commercial-arithmetic.percentages-and-profit";
const kp = (id: string) => ({ id, text: `Key point ${id} in words.`, accept: [`phrase ${id}`] });

const challenge: Challenge = challengeSchema.parse({
  id: "sec.challenge.sample",
  level: "sec",
  title: "Sample",
  summary: "A small challenge for tests.",
  classLevel: "SS1",
  minutes: 15,
  scenario: { setting: "A room to tile.", facts: [{ id: "length", label: "Length", value: 5, unit: "m" }] },
  stages: [
    { id: "s1", kind: "numeric", title: "Area", prompt: "Area?", hints: ["Length times width.", "Both in metres."], solution: "$5 \\times 4 = 20$", conceptIds: [SUB], answer: 20, unit: "m2", tolerance: { absolute: 0.01 } },
    { id: "s2", kind: "mcq", title: "Pick", prompt: "Which?", hints: ["Think."], solution: "b.", conceptIds: [SUB2], options: [{ id: "a", text: "Option A" }, { id: "b", text: "Option B" }, { id: "c", text: "Option C" }], correctOptionId: "b" },
    { id: "s3", kind: "order", title: "Order", prompt: "Order them.", hints: ["First things first."], solution: "a b c d.", conceptIds: [SUB2], items: [{ id: "a", text: "One" }, { id: "b", text: "Two" }, { id: "c", text: "Three" }, { id: "d", text: "Four" }] },
    {
      id: "s4", kind: "short", title: "Why", prompt: "Name two.", hints: ["Think."], solution: "Any two.", conceptIds: [SUB], marks: 2, modelAnswer: "Waste and rounding.",
      points: [{ id: "kp1", text: "Waste", accept: ["waste", "breakage"] }, { id: "kp2", text: "Rounding up", accept: ["round up"] }, { id: "kp3", text: "Labour", accept: ["labour"] }],
    },
    {
      id: "s5", kind: "choice", title: "Choose", prompt: "Which tile?", hints: ["Cost against wear."], solution: "a or b.", conceptIds: [SUB2], pickReasons: 2,
      options: [{ id: "a", text: "Cheap", score: 3, feedback: "Fine." }, { id: "b", text: "Strong", score: 3, feedback: "Fine." }, { id: "c", text: "Too few", score: 0, feedback: "No." }],
      reasons: [
        { id: "r1", text: "Saves money", supports: ["a"] },
        { id: "r2", text: "Extra covers cracks", supports: ["a", "b"] },
        { id: "r3", text: "Lasts longer", supports: ["b"] },
        { id: "r4", text: "False claim", supports: [] },
      ],
    },
  ],
  explain: { prompt: "Explain how you did it, step by step, to a friend.", keyPoints: [kp("kp1"), kp("kp2"), kp("kp3")] },
});
const NOW = "2026-12-22T10:00:00.000Z";

describe("stage marking", () => {
  const [numeric, mcq, order, short, choice] = challenge.stages;

  it("gives full marks on the first numeric try and half on the second", () => {
    expect(markStage(numeric, { kind: "numeric", value: 20, unit: "m2" }, 0)).toMatchObject({ ok: true, earned: 2, settled: true, tries: 1 });
    const miss = markStage(numeric, { kind: "numeric", value: 18, unit: "m2" }, 0);
    expect(miss).toMatchObject({ ok: false, earned: 0, settled: false, tries: 1 });
    expect(miss.message).toContain("one more try");
    expect(markStage(numeric, { kind: "numeric", value: 20, unit: "m2" }, 1)).toMatchObject({ ok: true, earned: 1, settled: true, tries: 2 });
    expect(markStage(numeric, { kind: "numeric", value: 18, unit: "m2" }, 1)).toMatchObject({ ok: false, earned: 0, settled: true });
  });

  it("marks an MCQ in one go", () => {
    expect(markStage(mcq, { kind: "mcq", optionId: "b" }, 0)).toMatchObject({ ok: true, earned: 1, settled: true });
    expect(markStage(mcq, { kind: "mcq", optionId: "a" }, 0)).toMatchObject({ ok: false, earned: 0, settled: true });
  });

  it("gives an order partial marks for neighbours in the right order", () => {
    if (order.kind !== "order") throw new Error();
    expect(markOrder(order, ["a", "b", "c", "d"], 1)).toMatchObject({ ok: true, earned: 2 });
    expect(markOrder(order, ["a", "b", "d", "c"], 1)).toMatchObject({ ok: false, earned: 1.5 });
    expect(markOrder(order, ["d", "c", "b", "a"], 1)).toMatchObject({ ok: false, earned: 0 });
  });

  it("marks a short answer by the guide points it covers, capped at the marks", () => {
    expect(markStage(short, { kind: "short", text: "You need extra for breakage, and you must round up the cartons, and pay labour." }, 0)).toMatchObject({ ok: true, earned: 2 });
    expect(markStage(short, { kind: "short", text: "You should allow for waste when you buy the tiles for the room." }, 0)).toMatchObject({ ok: false, earned: 1 });
    expect(markStage(short, { kind: "short", text: "There is no waste at all when tiling a floor like this one." }, 0).earned).toBe(0);
  });

  it("scores a choice by the rubric and by reasons that back it", () => {
    expect(stageMarks(choice)).toBe(5);
    expect(markStage(choice, { kind: "choice", optionId: "a", reasonIds: ["r1", "r2"] }, 0)).toMatchObject({ ok: true, earned: 5 });
    expect(markStage(choice, { kind: "choice", optionId: "b", reasonIds: ["r1", "r3"] }, 0)).toMatchObject({ ok: false, earned: 4 });
    expect(markStage(choice, { kind: "choice", optionId: "c", reasonIds: ["r4", "r2"] }, 0)).toMatchObject({ ok: false, earned: 0 });
  });

  it("refuses answers of the wrong shape without using a try", () => {
    expect(answerProblem(choice, { kind: "choice", optionId: "a", reasonIds: ["r1"] })).toMatch(/2 reasons/);
    expect(answerProblem(choice, { kind: "choice", optionId: "a", reasonIds: ["r1", "r1"] })).toMatch(/2 reasons/);
    expect(answerProblem(order, { kind: "order", order: ["a", "b", "c"] })).toMatch(/every step/);
    expect(answerProblem(short, { kind: "short", text: "Too short." })).toMatch(/sentence/);
    expect(answerProblem(mcq, { kind: "mcq", optionId: "z" })).toMatch(/options/);
    expect(answerProblem(mcq, { kind: "numeric", value: 1, unit: "m" })).toMatch(/does not fit/);
  });
});

describe("stage flow", () => {
  const begin = () => startChallenge(emptyChallengeState(), challenge.id, NOW);

  it("unlocks stages in order", () => {
    let state = begin();
    let active = state.active[challenge.id];
    expect(currentStageIndex(challenge, active)).toBe(0);
    expect(stageProblem(challenge, active, "s2")).toMatch(/before this one/);
    state = withOutcome(state, challenge.id, "s1", { kind: "numeric", value: 18, unit: "m2" }, markStage(challenge.stages[0], { kind: "numeric", value: 18, unit: "m2" }, 0));
    active = state.active[challenge.id];
    expect(currentStageIndex(challenge, active)).toBe(0);
    state = withOutcome(state, challenge.id, "s1", { kind: "numeric", value: 20, unit: "m2" }, markStage(challenge.stages[0], { kind: "numeric", value: 20, unit: "m2" }, 1));
    active = state.active[challenge.id];
    expect(currentStageIndex(challenge, active)).toBe(1);
    expect(stageProblem(challenge, active, "s1")).toMatch(/already settled/);
    expect(stageProblem(challenge, active, "s2")).toBeNull();
  });

  it("keeps the bench in progress unless a restart is asked", () => {
    const state = withHint(begin(), challenge.id, "s1", 2);
    expect(startChallenge(state, challenge.id, "later").active[challenge.id].stages.s1.hints).toBe(1);
    expect(startChallenge(state, challenge.id, "later", true).active[challenge.id].stages).toEqual({});
  });

  it("counts hints up to the number the stage has, and never on a settled stage", () => {
    let state = begin();
    for (let i = 0; i < 5; i += 1) state = withHint(state, challenge.id, "s1", 2);
    expect(stageRecord(state.active[challenge.id], "s1").hints).toBe(2);
    state = withOutcome(state, challenge.id, "s2", { kind: "mcq", optionId: "b" }, markStage(challenge.stages[1], { kind: "mcq", optionId: "b" }, 0));
    expect(withHint(state, challenge.id, "s2", 1).active[challenge.id].stages.s2.hints).toBe(0);
  });

  it("never re-marks a settled stage", () => {
    let state = begin();
    const right = markStage(challenge.stages[1], { kind: "mcq", optionId: "b" }, 0);
    state = withOutcome(state, challenge.id, "s2", { kind: "mcq", optionId: "b" }, right);
    const wrong = markStage(challenge.stages[1], { kind: "mcq", optionId: "a" }, 0);
    state = withOutcome(state, challenge.id, "s2", { kind: "mcq", optionId: "a" }, wrong);
    expect(stageRecord(state.active[challenge.id], "s2").earned).toBe(1);
  });

  it("keeps the better explanation", () => {
    let state = begin();
    state = withExplanation(state, challenge.id, { coverage: 67, mode: "quick", points: [], incorrect: [] });
    state = withExplanation(state, challenge.id, { coverage: 33, mode: "quick", points: [], incorrect: [] });
    expect(state.active[challenge.id].explanation?.coverage).toBe(67);
  });
});

function playThrough(hintsOnFirst = 0) {
  let state = startChallenge(emptyChallengeState(), challenge.id, NOW);
  for (let i = 0; i < hintsOnFirst; i += 1) state = withHint(state, challenge.id, "s1", 2);
  const answers = [
    { kind: "numeric" as const, value: 20, unit: "m2" as const },
    { kind: "mcq" as const, optionId: "a" },
    { kind: "order" as const, order: ["a", "b", "c", "d"] },
    { kind: "short" as const, text: "Remember the breakage allowance and round up the number of cartons you buy." },
    { kind: "choice" as const, optionId: "b", reasonIds: ["r2", "r3"] },
  ];
  challenge.stages.forEach((stage, i) => {
    state = withOutcome(state, challenge.id, stage.id, answers[i], markStage(stage, answers[i], 0));
  });
  return state;
}

describe("scoring", () => {
  it("adds up marks and concepts", () => {
    const state = playThrough();
    const active = state.active[challenge.id];
    expect(allSettled(challenge, active)).toBe(true);
    expect(totals(challenge, active)).toEqual({ earned: 2 + 0 + 2 + 2 + 5, outOf: 12, hints: 0, percent: 92 });
    const concepts = conceptResults(challenge, active);
    expect(concepts.find((c) => c.subtopicId === SUB)).toMatchObject({ earned: 4, outOf: 4, correct: true });
    expect(concepts.find((c) => c.subtopicId === SUB2)).toMatchObject({ earned: 7, outOf: 8, correct: true });
  });

  it("gives XP for accuracy, a no-hint bonus, an explanation bonus, and takes XP for hints but never marks", () => {
    expect(challengeXp({ earned: 12, outOf: 12, hints: 0, explanation: null })).toMatchObject({ accuracy: 50, noHints: 15, explanation: 0, total: 65 });
    expect(challengeXp({ earned: 12, outOf: 12, hints: 2, explanation: 100 })).toMatchObject({ accuracy: 50, noHints: 0, explanation: 10, hintCost: 8, total: 52 });
    expect(challengeXp({ earned: 3, outOf: 12, hints: 0, explanation: null }).noHints).toBe(0);
    expect(challengeXp({ earned: 0, outOf: 12, hints: 3, explanation: null }).total).toBe(0);
    const withHints = playThrough(2).active[challenge.id];
    expect(totals(challenge, withHints).earned).toBe(totals(challenge, playThrough(0).active[challenge.id]).earned);
  });

  it("adds only the improvement on the best run, and counts mastery on the first finish only", () => {
    let state = playThrough();
    const first = scoreAttempt(challenge, state.active[challenge.id], state, NOW);
    expect(first.countedForMastery).toBe(true);
    expect(first.xp.awarded).toBe(first.xp.total);
    state = finishChallenge(state, first);
    expect(state.active[challenge.id]).toBeUndefined();

    const again = playThrough(1);
    const replay = scoreAttempt(challenge, again.active[challenge.id], state, NOW);
    expect(replay.countedForMastery).toBe(false);
    expect(replay.xp.total).toBeLessThan(first.xp.total);
    expect(replay.xp.awarded).toBe(0);
  });
});

describe("what reaches the browser", () => {
  const pub = JSON.stringify(toPublicChallenge(challenge));

  it("holds no answers, hints, rubric or solution", () => {
    for (const leak of ["correctOptionId", "\"answer\"", "tolerance", "solution", "supports", "score", "feedback", "accept", "modelAnswer", "Length times width", "keyPoints"]) {
      expect(pub, leak).not.toContain(leak);
    }
  });

  it("never shows an order in its right order", () => {
    const stage = toPublicChallenge(challenge).stages[2];
    expect(stage.kind === "order" && stage.items.map((i) => i.id).join("")).not.toBe("abcd");
  });

  it("reveals a stage only once it is settled", () => {
    const state = playThrough();
    const active = state.active[challenge.id];
    expect(revealStage(challenge.stages[0], { tries: 0, hints: 0, earned: 0, ok: false, settled: false })).toBeNull();
    expect(revealStage(challenge.stages[0], stageRecord(active, "s1"))).toMatchObject({ kind: "numeric", answer: "20 m²" });
    expect(revealStage(challenge.stages[3], stageRecord(active, "s4"))).toMatchObject({ kind: "short", points: [{ covered: true }, { covered: true }, { covered: false }] });
  });
});
