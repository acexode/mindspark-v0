import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/domain/planner/dates";
import { answerProbe, chooseProbes, startCheck, triggerQuestions } from "./check";
import { countHits, hitsFromEvidence, recordHit, recordHits, REAWAKEN_AFTER_DISMISSED, SUSPECT_WINDOW_DAYS } from "./detect";
import { answerFollowUp, followUpDue, markGuided, patternAgenda, snooze } from "./followup";
import { pickRemedyBlocks } from "./remedy";
import { groupPatterns, readMisconceptionMap, reportPatterns } from "./summary";
import type { MisconceptionHit, MisconceptionState } from "./types";

const ID = "sec.mathematics.mc.square-of-sum-as-sum-of-squares";
const D0 = "2027-01-04";
const hit = (q: string, on = D0, extra: Partial<MisconceptionHit> = {}): MisconceptionHit => ({ q, on, ...extra });

function run(hits: MisconceptionHit[], start?: MisconceptionState) {
  let state = start;
  const changes = [];
  for (const h of hits) {
    const result = recordHit(state, ID, h, h.on);
    state = result.state;
    if (result.change) changes.push(result.change);
  }
  return { state: state!, changes };
}

describe("detect: when a misconception becomes suspected", () => {
  it.each([
    ["one hit", [hit("q1")], "noticed"],
    ["the same question twice", [hit("q1"), hit("q1", addDays(D0, 1))], "noticed"],
    ["two different questions on one day", [hit("q1"), hit("q2")], "suspected"],
    ["two questions 14 days apart", [hit("q1"), hit("q2", addDays(D0, SUSPECT_WINDOW_DAYS))], "suspected"],
    ["two questions 15 days apart", [hit("q1"), hit("q2", addDays(D0, SUSPECT_WINDOW_DAYS + 1))], "noticed"],
    ["one very-sure hit", [hit("q1", D0, { conf: 3 })], "suspected"],
    ["one fairly-sure hit", [hit("q1", D0, { conf: 2 })], "noticed"],
    ["two predictions", [hit("ex1", D0, { weak: true }), hit("ex2", D0, { weak: true })], "noticed"],
    ["a prediction and a question", [hit("ex1", D0, { weak: true }), hit("q1")], "suspected"],
    ["a very-sure prediction does not shortcut", [hit("ex1", D0, { weak: true, conf: 3 })], "noticed"],
  ] as const)("%s → %s", (_label, hits, status) => {
    expect(run([...hits]).state.status).toBe(status);
  });

  it("logs only the move to suspected, with a reason", () => {
    const { changes } = run([hit("q1"), hit("q2")]);
    expect(changes).toEqual([{ id: ID, from: "noticed", to: "suspected", reason: expect.stringContaining("two different questions") }]);
  });

  it("keeps only the last five hits", () => {
    const { state } = run(["a", "b", "c", "d", "e", "f", "g"].map((q) => hit(q)));
    expect(state.hits.map((h) => h.q)).toEqual(["c", "d", "e", "f", "g"]);
  });

  it("counts a prediction at most once, and only beside a question", () => {
    expect(countHits([hit("ex1", D0, { weak: true }), hit("ex2", D0, { weak: true })], D0).total).toBe(0);
    expect(countHits([hit("q1"), hit("ex1", D0, { weak: true }), hit("ex2", D0, { weak: true })], D0).total).toBe(2);
  });
});

function confirmed(on = D0): MisconceptionState {
  let state = run([hit("q1", on), hit("q2", on)]).state;
  state = startCheck(state, ["p1", "p2", "p3"], on)!.state;
  state = answerProbe(state, ID, "p1", false, true, on)!.state;
  state = answerProbe(state, ID, "p2", false, true, on)!.state;
  return answerProbe(state, ID, "p3", true, false, on)!.state;
}

describe("check: probes and verdicts", () => {
  const input = {
    subtopicIds: ["s1"],
    preferred: ["p3", "p1"],
    pool: [
      { id: "p1", subtopicId: "s1" },
      { id: "p2", subtopicId: "s1" },
      { id: "p3", subtopicId: "s1" },
      { id: "p4", subtopicId: "s1" },
      { id: "x1", subtopicId: "s2" },
      { id: "t1", subtopicId: "s1" },
    ],
    answered: new Set(["p3"]),
    exclude: new Set(["t1"]),
  };

  it("asks unanswered first, then the catalogue's probes, never a trigger or another subtopic", () => {
    expect(chooseProbes(input)).toEqual(["p1", "p2", "p4"]);
    expect(chooseProbes({ ...input, answered: new Set() })).toEqual(["p3", "p1", "p2"]);
  });

  it("never asks the questions that raised the suspicion", () => {
    expect(triggerQuestions(run([hit("q1"), hit("q2"), hit("ex", D0, { weak: true })]).state)).toEqual(new Set(["q1", "q2"]));
  });

  it("will not start without enough probes, or from a status other than suspected", () => {
    const suspected = run([hit("q1"), hit("q2")]).state;
    expect(startCheck(suspected, ["p1"], D0)).toBeNull();
    expect(startCheck(run([hit("q1")]).state, ["p1", "p2"], D0)).toBeNull();
  });

  it("keeps the same questions when a started check is started again", () => {
    const started = startCheck(run([hit("q1"), hit("q2")]).state, ["p1", "p2", "p3"], D0)!.state;
    expect(startCheck(started, ["p9", "p8"], D0)!.state.check!.questionIds).toEqual(["p1", "p2", "p3"]);
  });

  it.each([
    ["two of three the pattern's way", [[false, true], [false, true], [true, false]], "confirmed"],
    ["all three", [[false, true], [false, true], [false, true]], "confirmed"],
    ["one of three", [[false, true], [true, false], [true, false]], "dismissed"],
    ["wrong, but a different mistake", [[false, false], [false, false], [false, true]], "dismissed"],
    ["all right", [[true, false], [true, false], [true, false]], "dismissed"],
  ] as const)("%s → %s", (_label, answers, verdict) => {
    let state = startCheck(run([hit("q1"), hit("q2")]).state, ["p1", "p2", "p3"], D0)!.state;
    let last = null;
    answers.forEach(([ok, pattern], i) => {
      last = answerProbe(state, ID, `p${i + 1}`, ok, pattern, D0)!;
      state = last.state;
    });
    expect(state.status).toBe(verdict);
    expect(last!.change).toMatchObject({ from: "checking", to: verdict, reason: expect.any(String) });
  });

  it("ignores a question outside the check and a repeat answer", () => {
    const state = startCheck(run([hit("q1"), hit("q2")]).state, ["p1", "p2", "p3"], D0)!.state;
    expect(answerProbe(state, ID, "zz", false, true, D0)).toBeNull();
    const once = answerProbe(state, ID, "p1", false, true, D0)!.state;
    expect(answerProbe(once, ID, "p1", true, false, D0)!.state.check!.answers).toHaveLength(1);
  });

  it("confirms on both of a two-question check", () => {
    let state = startCheck(run([hit("q1"), hit("q2")]).state, ["p1", "p2"], D0)!.state;
    state = answerProbe(state, ID, "p1", false, true, D0)!.state;
    expect(answerProbe(state, ID, "p2", false, true, D0)!.verdict).toBe("confirmed");
  });
});

describe("dismissed: a cool-off before it is suspected again", () => {
  function dismissed() {
    let state = startCheck(run([hit("q1"), hit("q2")]).state, ["p1", "p2", "p3"], D0)!.state;
    for (const p of ["p1", "p2", "p3"]) state = answerProbe(state, ID, p, true, false, D0)!.state;
    return state;
  }

  it("clears the old hits", () => {
    expect(dismissed()).toMatchObject({ status: "dismissed", hits: [] });
  });

  it(`needs ${REAWAKEN_AFTER_DISMISSED} new hits, even a very-sure one does not shortcut`, () => {
    const day = addDays(D0, 2);
    expect(run([hit("a", day, { conf: 3 }), hit("b", day)], dismissed()).state.status).toBe("dismissed");
    const again = run([hit("a", day), hit("b", day), hit("c", day)], dismissed());
    expect(again.state.status).toBe("suspected");
    expect(again.changes[0]).toMatchObject({ from: "dismissed", to: "suspected" });
  });
});

describe("follow-ups: 3 and then 7 days later", () => {
  it("is due three days after confirmation", () => {
    const state = confirmed();
    expect(state.nextCheckOn).toBe(addDays(D0, 3));
    expect(followUpDue(state, addDays(D0, 2))).toBe(false);
    expect(followUpDue(state, addDays(D0, 3))).toBe(true);
    expect(answerFollowUp(state, ID, true, addDays(D0, 2))).toBeNull();
  });

  it("resolves after two right on separate days", () => {
    const first = answerFollowUp(confirmed(), ID, true, addDays(D0, 3))!;
    expect(first.state).toMatchObject({ status: "confirmed", rightInARow: 1, nextCheckOn: addDays(D0, 10) });
    expect(first.change).toBeNull();
    expect(followUpDue(first.state, addDays(D0, 3))).toBe(false);
    const second = answerFollowUp(first.state, ID, true, addDays(D0, 10))!;
    expect(second.state).toMatchObject({ status: "resolved", hits: [] });
    expect(second.change).toMatchObject({ from: "confirmed", to: "resolved" });
  });

  it("goes back to confirmed, three days on, when wrong again", () => {
    const first = answerFollowUp(confirmed(), ID, true, addDays(D0, 3))!.state;
    const wrong = answerFollowUp(first, ID, false, addDays(D0, 10))!;
    expect(wrong.state).toMatchObject({ status: "confirmed", rightInARow: 0, nextCheckOn: addDays(D0, 13) });
    expect(wrong.change).toMatchObject({ to: "confirmed" });
  });

  it("a slip in practice restarts the count", () => {
    const first = answerFollowUp(confirmed(), ID, true, addDays(D0, 3))!.state;
    const slipped = recordHit(first, ID, hit("q9", addDays(D0, 5)), addDays(D0, 5));
    expect(slipped.state).toMatchObject({ status: "confirmed", rightInARow: 0 });
    expect(slipped.change).toBeNull();
  });

  it("the fix-it pathway moves the first follow-up to three days after it", () => {
    const guided = markGuided(confirmed(), addDays(D0, 2))!;
    expect(guided).toMatchObject({ guidedOn: addDays(D0, 2), nextCheckOn: addDays(D0, 5) });
    expect(markGuided(run([hit("q1")]).state, D0)).toBeNull();
  });

  it("a resolved one comes back by the usual rule", () => {
    const resolved = answerFollowUp(answerFollowUp(confirmed(), ID, true, addDays(D0, 3))!.state, ID, true, addDays(D0, 10))!.state;
    const day = addDays(D0, 20);
    expect(run([hit("a", day)], resolved).state.status).toBe("resolved");
    expect(run([hit("a", day), hit("b", day)], resolved).state.status).toBe("suspected");
  });
});

describe("agenda, groups and the report", () => {
  const suspected = run([hit("q1"), hit("q2")]).state;
  const map = {
    "sec.mathematics.mc.a": suspected,
    "sec.mathematics.mc.b": confirmed(),
    "sec.mathematics.mc.c": { ...confirmed(), guidedOn: D0 },
    "sec.mathematics.mc.d": run([hit("q1")]).state,
    "sec.mathematics.mc.e": { status: "resolved" as const, hits: [], since: D0, reason: "x" },
  };

  it("ranks a due follow-up first and leaves out what needs nothing today", () => {
    expect(patternAgenda(map, D0).map((i) => [i.id.slice(-1), i.kind])).toEqual([
      ["a", "check"],
      ["b", "fix"],
    ]);
    expect(patternAgenda(map, addDays(D0, 3))[0]).toMatchObject({ kind: "follow-up" });
  });

  it("a snoozed suspicion waits a day", () => {
    const snoozed = { "sec.mathematics.mc.a": snooze(suspected, D0) };
    expect(patternAgenda(snoozed, D0)).toEqual([]);
    expect(patternAgenda(snoozed, addDays(D0, 1))).toHaveLength(1);
  });

  it("groups for the Patterns tab and the report", () => {
    expect(groupPatterns(map)).toEqual({
      suspected: ["sec.mathematics.mc.a"],
      confirmed: ["sec.mathematics.mc.b", "sec.mathematics.mc.c"],
      resolved: ["sec.mathematics.mc.e"],
    });
    expect(reportPatterns(map)).toEqual({ working: ["sec.mathematics.mc.b", "sec.mathematics.mc.c"], resolved: 1 });
  });

  it("drops stored entries that do not parse", () => {
    const read = readMisconceptionMap({ ...map, "not-an-id": suspected, "sec.mathematics.mc.z": { status: "odd" } });
    expect(Object.keys(read).sort()).toEqual(Object.keys(map).sort());
    expect(readMisconceptionMap(null)).toEqual({});
  });
});

describe("hits from evidence", () => {
  const lookup = {
    forAnswer: (q: string, opt: string) => (q === "q1" && opt === "b" ? ID : null),
    forPrediction: (ex: string, step: number, opt: string) => (ex === "ex1" && step === 2 && opt === "c" ? ID : null),
  };

  it("reads wrong answers and wrong predictions that map, and nothing else", () => {
    const events = [
      { k: "answer", at: "t", q: "q1", sub: "s", ok: false, opt: "b", src: "practice", conf: 3 as const },
      { k: "answer", at: "t", q: "q1", sub: "s", ok: true, opt: "a", src: "practice" },
      { k: "answer", at: "t", q: "q2", sub: "s", ok: false, opt: "b", src: "practice" },
      { k: "worked-example", at: "t", sub: "s", ex: "ex1", act: "predict", step: 2, ok: false, opt: "c" },
      { k: "worked-example", at: "t", sub: "s", ex: "ex1", act: "end" },
      { k: "lesson", at: "t", sub: "s" },
    ];
    expect(hitsFromEvidence(events, lookup, D0)).toEqual([
      { id: ID, hit: { q: "q1", on: D0, conf: 3 } },
      { id: ID, hit: { q: "ex1", on: D0, weak: true } },
    ]);
  });

  it("applies a batch in order", () => {
    const { map, changes } = recordHits(undefined, [{ id: ID, hit: hit("q1") }, { id: ID, hit: hit("q2") }], D0);
    expect(map[ID]!.status).toBe("suspected");
    expect(changes).toHaveLength(1);
  });
});

describe("remedy blocks", () => {
  const blocks = [
    { type: "hook", text: "Imagine a field." },
    { type: "text", markdown: "A surd is a root that cannot be simplified to a whole number." },
    { type: "callout", variant: "warning", title: "Squaring a bracket", text: "Square the whole bracket: the middle term matters." },
    { type: "worked_example", title: "Expand", prompt: "Expand $(2+\\sqrt3)^2$", steps: [{ text: "Multiply the bracket by itself" }, { text: "Collect the middle term" }], answer: "7+4\\sqrt3" },
    { type: "summary", points: ["a", "b"] },
  ];

  it("picks the blocks that share words with the misconception, warnings first, in lesson order", () => {
    expect(pickRemedyBlocks(blocks, "Squares each term in a bracket separately, missing the middle term")).toEqual([2, 3]);
  });

  it("leaves out a second block that shares only a word by chance", () => {
    const chance = [
      { type: "worked_example", title: "Simplifying a surd", prompt: "Simplify $\\sqrt{50}$", steps: [{ text: "Find the largest perfect square" }, { text: "Take its root" }], answer: "5\\sqrt2" },
      { type: "callout", variant: "warning", title: "Expand brackets carefully", text: "Square the whole bracket: the middle term is the one lost." },
    ];
    expect(pickRemedyBlocks(chance, "Squares each term in a bracket separately, so the middle term is lost")).toEqual([1]);
  });

  it("falls back to warnings and worked examples when no words match", () => {
    expect(pickRemedyBlocks(blocks, "zzz qqq")).toEqual([2, 3]);
    expect(pickRemedyBlocks([{ type: "hook" }], "zzz")).toEqual([]);
  });
});
