import { describe, expect, it } from "vitest";
import { qid, trail } from "@/tests/helpers/exam-trail";
import { buildContext } from "./context";
import { avoidableFinding, blanksFinding, changesFinding, classifyChanges, skippedStrengthsFinding } from "./findings-answers";
import { fatigueFinding, rushedFinding, rushedIds, sinksFinding } from "./findings-time";

const phy = (n: number) => qid("phy", n);

describe("rushed answers", () => {
  it("finds wrong answers in under a third of the subject median, worth the student's usual accuracy", () => {
    const t = trail([{ subjectId: "phy", count: 10, weight: 2.5 }], 20).run("phy", 1, 8, 40).visit(phy(9), 10, ["b"]).visit(phy(10), 12, ["b"]);
    const f = rushedFinding(buildContext(t.input()));
    expect(f).toMatchObject({ kind: "rushed", tone: "fix", questionIds: [phy(9), phy(10)], subjectId: "phy", marksAtStake: 5 });
    expect(f?.facts).toMatchObject({ count: 2, medianSeconds: 40, underSeconds: 13 });
    expect(f?.reason).toMatch(/under a third of your usual time/);
  });

  it("does not count a quick right answer", () => {
    const t = trail([{ subjectId: "phy", count: 10 }], 20).run("phy", 1, 8, 40).visit(phy(9), 10, ["a"]).visit(phy(10), 10, ["a"]);
    expect(rushedIds(buildContext(t.input())).size).toBe(0);
  });

  it("uses a strict third and needs at least two", () => {
    // Median 45: 15 seconds is exactly a third, so not rushed; 14 is, but one is not enough.
    const t = trail([{ subjectId: "phy", count: 10 }], 20).run("phy", 1, 8, 45).visit(phy(9), 15, ["b"]).visit(phy(10), 14, ["b"]);
    const ctx = buildContext(t.input());
    expect([...rushedIds(ctx)]).toEqual([phy(10)]);
    expect(rushedFinding(ctx)).toBeNull();
  });

  it("needs a subject median, so a handful of questions is never judged", () => {
    const t = trail([{ subjectId: "phy", count: 4 }], 20).run("phy", 1, 2, 60).visit(phy(3), 5, ["b"]).visit(phy(4), 5, ["b"]);
    expect(rushedFinding(buildContext(t.input()))).toBeNull();
  });
});

describe("changed answers", () => {
  function changed() {
    return trail([{ subjectId: "phy", count: 6, weight: 2 }], 20)
      .visit(phy(1), 30, ["b", "a"]) // wrong to right
      .visit(phy(2), 30, ["a", "b"]) // right to wrong
      .visit(phy(3), 30, ["a", "c"]) // right to wrong
      .visit(phy(4), 30, ["b", "c"]) // wrong to wrong
      .visit(phy(5), 30, ["a", "b", "a"]) // right to wrong, then wrong to right
      .visit(phy(6), 30, ["a"]);
  }

  it("classifies every change", () => {
    const tally = classifyChanges(buildContext(changed().input()));
    expect(tally.rightToWrong).toEqual([phy(2), phy(3), phy(5)]);
    expect(tally.wrongToRight).toEqual([phy(1), phy(5)]);
    expect(tally.wrongToWrong).toEqual([phy(4)]);
  });

  it("reports the net marks lost when changes hurt", () => {
    const f = changesFinding(buildContext(changed().input()));
    expect(f).toMatchObject({ kind: "changes", tone: "fix", marksAtStake: 2, facts: { changes: 6, rightToWrong: 3, wrongToRight: 2, wrongToWrong: 1 } });
  });

  it("reports a habit to keep when changes helped", () => {
    const t = trail([{ subjectId: "phy", count: 3 }], 20).visit(phy(1), 30, ["b", "a"]).visit(phy(2), 30, ["c", "a"]).visit(phy(3), 30, ["b", "c"]);
    expect(changesFinding(buildContext(t.input()))).toMatchObject({ tone: "keep", marksAtStake: 2 });
  });

  it("needs three changes and an imbalance", () => {
    const two = trail([{ subjectId: "phy", count: 2 }], 20).visit(phy(1), 30, ["a", "b"]).visit(phy(2), 30, ["a", "b"]);
    expect(changesFinding(buildContext(two.input()))).toBeNull();
    const even = trail([{ subjectId: "phy", count: 4 }], 20).visit(phy(1), 30, ["a", "b"]).visit(phy(2), 30, ["b", "a"]).visit(phy(3), 30, ["b", "c"]);
    expect(changesFinding(buildContext(even.input()))).toBeNull();
  });
});

describe("fatigue", () => {
  it("reports a drop in the last quarter of the time used", () => {
    // Answers every 30 seconds over 1205: questions 30 to 40 fall in the last quarter, five of them wrong.
    const wrongLate = [31, 33, 35, 37, 39];
    const t = trail([{ subjectId: "phy", count: 40 }], 30).run("phy", 1, 40, 30, wrongLate);
    const f = fatigueFinding(buildContext(t.input()));
    expect(f).toMatchObject({ kind: "fatigue", facts: { firstPercent: 100, lastPercent: 55, lastAnswered: 11 } });
    expect(f!.marksAtStake).toBe(5);
  });

  it("allows for doing the hardest subject last", () => {
    const t = trail([{ subjectId: "eng", count: 20 }, { subjectId: "phy", count: 20 }], 30)
      .run("eng", 1, 20, 30)
      .run("phy", 1, 20, 30, [1, 3, 5, 7, 9, 11, 13, 15, 17, 19]);
    expect(fatigueFinding(buildContext(t.input()))).toBeNull();
  });

  it("is not reported from fewer than eight answers in a quarter", () => {
    const t = trail([{ subjectId: "phy", count: 28 }], 30).run("phy", 1, 28, 30, [22, 23, 24, 25, 26, 27, 28]);
    expect(fatigueFinding(buildContext(t.input()))).toBeNull();
  });
});

describe("time sinks", () => {
  it("finds questions over three times the median and prices them against the blanks", () => {
    const t = trail([{ subjectId: "phy", count: 12 }], 20).run("phy", 1, 4, 40).visit(phy(5), 200, ["b"]).run("phy", 6, 10, 40);
    const f = sinksFinding(buildContext(t.input()));
    expect(f).toMatchObject({ kind: "sinks", questionIds: [phy(5)], facts: { count: 1, stillWrong: 1, pressured: 2, longestSeconds: 200 } });
    // Two questions recoverable (the blanks), at 9 right out of 10 answered.
    expect(f!.marksAtStake).toBe(1.8);
  });

  it("costs nothing when every question was answered", () => {
    const t = trail([{ subjectId: "phy", count: 10 }], 20).run("phy", 1, 4, 40).visit(phy(5), 200, ["a"]).run("phy", 6, 10, 40);
    expect(sinksFinding(buildContext(t.input()))).toMatchObject({ marksAtStake: 0 });
  });

  it("ignores a slow question that is still quick, and small totals", () => {
    const fast = trail([{ subjectId: "phy", count: 10 }], 20).run("phy", 1, 9, 10).visit(phy(10), 40, ["a"]);
    expect(sinksFinding(buildContext(fast.input()))).toBeNull();
    const small = trail([{ subjectId: "phy", count: 10 }], 20).run("phy", 1, 9, 40).visit(phy(10), 130, ["a"]);
    expect(sinksFinding(buildContext(small.input()))).toBeNull();
  });
});

describe("blanks", () => {
  it("separates blanks in strong topics from the rest", () => {
    const t = trail([{ subjectId: "phy", count: 4, weight: 2.5, mastery: 40 }], 20).setMastery(phy(3), 80).run("phy", 1, 2, 30);
    const ctx = buildContext(t.input());
    expect(skippedStrengthsFinding(ctx)).toMatchObject({ kind: "skipped-strengths", questionIds: [phy(3)], marksAtStake: 2 });
    expect(blanksFinding(ctx)).toMatchObject({ kind: "blanks", questionIds: [phy(4)], marksAtStake: 0.6, facts: { count: 1, timedOut: 0 } });
  });

  it("says when time ran out", () => {
    const t = trail([{ subjectId: "phy", count: 3 }], 1).run("phy", 1, 2, 30);
    expect(blanksFinding(buildContext(t.input({ submitAt: 60 })))?.facts.timedOut).toBe(1);
  });

  it("reports nothing when every question was answered", () => {
    const t = trail([{ subjectId: "phy", count: 2, mastery: 90 }], 20).run("phy", 1, 2, 30, [1]);
    const ctx = buildContext(t.input());
    expect(blanksFinding(ctx)).toBeNull();
    expect(skippedStrengthsFinding(ctx)).toBeNull();
  });
});

describe("avoidable errors", () => {
  it("finds wrong answers in strong topics that were rushed or changed", () => {
    const t = trail([{ subjectId: "phy", count: 10, mastery: 70 }], 20)
      .run("phy", 1, 6, 40)
      .visit(phy(7), 40, ["b"]) // wrong, but neither rushed nor changed
      .visit(phy(8), 5, ["b"]) // rushed
      .visit(phy(9), 40, ["a", "b"]) // changed
      .visit(phy(10), 40, ["a"]);
    const f = avoidableFinding(buildContext(t.input()));
    expect(f).toMatchObject({ questionIds: [phy(8), phy(9)], facts: { count: 2, rushed: 1, changed: 1 }, marksAtStake: 1.4 });
  });

  it("leaves out weak topics", () => {
    const t = trail([{ subjectId: "phy", count: 8, mastery: 50 }], 20).run("phy", 1, 6, 40).visit(phy(7), 5, ["b"]).visit(phy(8), 40, ["a", "b"]);
    expect(avoidableFinding(buildContext(t.input()))).toBeNull();
  });
});
