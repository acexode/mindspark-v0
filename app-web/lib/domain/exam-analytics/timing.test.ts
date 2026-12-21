import { describe, expect, it } from "vitest";
import { qid, trail } from "@/tests/helpers/exam-trail";
import { answerHistories, finalAnswerTimes, median, quarterOf, quarterStats, secondsByQuestion, sectionTimings, viewSpans } from "./timing";

describe("median", () => {
  it("handles odd, even and empty lists", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNull();
  });
});

describe("time per question", () => {
  it("runs each view until the next and leaves the loading time unassigned", () => {
    const t = trail([{ subjectId: "phy", count: 3 }], 10).visit(qid("phy", 1), 30).visit(qid("phy", 2), 50).visit(qid("phy", 1), 20);
    const spans = viewSpans(t.input());
    expect(spans.map((s) => [s.q, s.from, s.to])).toEqual([
      [qid("phy", 1), 5, 35],
      [qid("phy", 2), 35, 85],
      [qid("phy", 1), 85, 105],
    ]);
    const seconds = secondsByQuestion(spans);
    expect(seconds.get(qid("phy", 1))).toBe(50);
    expect(seconds.get(qid("phy", 2))).toBe(50);
    expect(seconds.has(qid("phy", 3))).toBe(false);
  });

  it("stops the last question at the deadline when the paper ran out", () => {
    const t = trail([{ subjectId: "phy", count: 2 }], 1).visit(qid("phy", 1), 30).visit(qid("phy", 2), 100);
    const spans = viewSpans(t.input({ submitAt: 200 }));
    expect(spans[1].to).toBe(60);
  });

  it("ignores views of questions not on the paper", () => {
    const t = trail([{ subjectId: "phy", count: 1 }], 10).visit("stranger.q1", 30).visit(qid("phy", 1), 30);
    expect(viewSpans(t.input()).map((s) => s.q)).toEqual([qid("phy", 1)]);
  });
});

describe("per section", () => {
  it("gives a median only from five looked-at questions", () => {
    const four = trail([{ subjectId: "chm", count: 6 }], 30).run("chm", 1, 4, 40);
    const input = four.input();
    expect(sectionTimings(input, secondsByQuestion(viewSpans(input)))[0].medianSeconds).toBeNull();
    const five = trail([{ subjectId: "chm", count: 6 }], 30).run("chm", 1, 5, 40, [2]);
    const input5 = five.input();
    const timing = sectionTimings(input5, secondsByQuestion(viewSpans(input5)))[0];
    expect(timing).toMatchObject({ questions: 6, answered: 5, correct: 4, seconds: 200, medianSeconds: 40 });
  });
});

describe("per quarter", () => {
  it("places each final answer in the quarter of time used it was given in", () => {
    expect(quarterOf(0, 100)).toBe(1);
    expect(quarterOf(25, 100)).toBe(2);
    expect(quarterOf(99, 100)).toBe(4);
    expect(quarterOf(100, 100)).toBe(4);
    const t = trail([{ subjectId: "eng", count: 8 }], 20).run("eng", 1, 8, 50, [7, 8]);
    const input = t.input();
    const stats = quarterStats(input, finalAnswerTimes(input));
    // Answers at 54, 104, ... 404 seconds out of 405 used: quarters end at 101, 203, 304 and 405.
    expect(stats.map((s) => s.answered)).toEqual([1, 2, 2, 3]);
    expect(stats[3]).toEqual({ quarter: 4, answered: 3, correct: 1 });
  });

  it("times a changed answer by its last change", () => {
    const t = trail([{ subjectId: "eng", count: 2 }], 20).visit(qid("eng", 1), 20, ["b"]).visit(qid("eng", 2), 20, ["a"]).visit(qid("eng", 1), 20, ["a"]);
    const times = finalAnswerTimes(t.input());
    expect(times.get(qid("eng", 1))).toBe(64);
  });
});

describe("answerHistories", () => {
  it("lists each question's options in order", () => {
    const t = trail([{ subjectId: "eng", count: 2 }], 20).visit(qid("eng", 1), 20, ["b", "c"]).visit(qid("eng", 2), 20, ["a"]).visit(qid("eng", 1), 20, ["a"]);
    const h = answerHistories(t.events);
    expect(h.get(qid("eng", 1))).toEqual(["b", "c", "a"]);
    expect(h.get(qid("eng", 2))).toEqual(["a"]);
  });
});
