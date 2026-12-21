import { describe, expect, it } from "vitest";
import { qid, trail } from "@/tests/helpers/exam-trail";
import { readTrend, trendPoint, trendWindow, type TrendPoint } from "./trend";

const noun = { one: "mock", many: "mocks" };
const point = (id: string, day: number, p: Partial<TrendPoint> = {}): TrendPoint => ({
  sessionId: id,
  at: `2026-12-${String(day).padStart(2, "0")}T10:00:00.000Z`,
  scorePercent: 50,
  secondsPerQuestion: 50,
  slips: 4,
  blanks: 6,
  rightToWrong: 3,
  questions: 40,
  ...p,
});

describe("trendPoint", () => {
  it("counts slips, blanks and right-to-wrong changes with the coach's own rules", () => {
    const t = trail([{ subjectId: "phy", count: 20 }], 30)
      .run("phy", 1, 12, 60)
      .visit(qid("phy", 13), 5, ["b"])
      .visit(qid("phy", 14), 4, ["c"])
      .visit(qid("phy", 15), 60, ["a", "b"]);
    const p = trendPoint("m1", t.input())!;
    expect(p.slips).toBe(2);
    expect(p.blanks).toBe(5);
    expect(p.rightToWrong).toBe(1);
    expect(p.scorePercent).toBe(60);
    expect(p.questions).toBe(20);
    expect(p.secondsPerQuestion).toBeGreaterThan(40);
  });

  it("gives nothing for a paper with no timing", () => {
    const t = trail([{ subjectId: "phy", count: 5 }], 10).run("phy", 1, 5, 30);
    expect(trendPoint("m1", t.input({ noEvents: true }))).toBeNull();
  });
});

describe("trendWindow", () => {
  it("keeps the last five up to the paper being reviewed, oldest first", () => {
    const all = [1, 2, 3, 4, 5, 6, 7, 8].map((d) => point(`m${d}`, d)).reverse();
    expect(trendWindow(all, "m7").map((p) => p.sessionId)).toEqual(["m3", "m4", "m5", "m6", "m7"]);
    expect(trendWindow(all, "m2").map((p) => p.sessionId)).toEqual(["m1", "m2"]);
  });
});

describe("readTrend", () => {
  it("says one paper is not a trend", () => {
    const r = readTrend([point("m1", 1)], noun);
    expect(r.enough).toBe(false);
    expect(r.lines[0]).toMatch(/^One mock is not a trend yet/);
  });

  it("names what improved and what got worse since the last paper", () => {
    const r = readTrend([point("m1", 1), point("m2", 2, { scorePercent: 58, slips: 1, blanks: 9 })], noun);
    expect(r.enough).toBe(true);
    expect(r.lines).toEqual(["Since your last mock, your score went from 50% to 58% and rushed slips went from 4 to 1.", "Watch this: blanks went from 6 to 9."]);
  });

  it("does not praise speed that cost marks", () => {
    const r = readTrend([point("m1", 1), point("m2", 2), point("m3", 3, { secondsPerQuestion: 30, scorePercent: 42 })], noun);
    expect(r.lines.join(" ")).toBe("Over your last 3 mocks, your score went from 50% to 42% and your time per question went from 50 to 30 seconds.");
  });

  it("says when nothing moved", () => {
    expect(readTrend([point("m1", 1), point("m2", 2, { slips: 5 })], noun).lines).toEqual(["Since your last mock, your pace, slips and blanks have stayed about the same."]);
  });
});
