import { describe, expect, it } from "vitest";
import { planBlocks, sinkMarks, ticks, timelineBlocks } from "./timeline";
import type { Span, TimePlan } from "./types";

const spans: Span[] = [
  { q: "a1", section: 0, from: 5, to: 40 },
  { q: "a2", section: 0, from: 40, to: 90 },
  { q: "b1", section: 1, from: 90, to: 300 },
  { q: "b2", section: 1, from: 300, to: 320 },
  { q: "a2", section: 0, from: 320, to: 350 },
];

describe("timeline", () => {
  it("joins back-to-back visits in one section", () => {
    expect(timelineBlocks(spans)).toEqual([
      { section: 0, from: 5, to: 90 },
      { section: 1, from: 90, to: 320 },
      { section: 0, from: 320, to: 350 },
    ]);
  });

  it("marks each sink at the middle of its longest visit with its total time", () => {
    expect(sinkMarks(spans, ["b1", "a2", "missing"])).toEqual([
      { q: "b1", section: 1, at: 195, seconds: 210 },
      { q: "a2", section: 0, at: 65, seconds: 80 },
    ]);
  });

  it("lays the plan out in paper order with review last", () => {
    const plan: TimePlan = {
      rows: [
        { subjectId: "eng", name: "English", questions: 60, minutes: 40, secondsPerQuestion: 40, usedMinutes: 50 },
        { subjectId: "phy", name: "Physics", questions: 40, minutes: 30, secondsPerQuestion: 45, usedMinutes: 25 },
      ],
      reviewMinutes: 10,
      totalMinutes: 80,
      reason: "",
    };
    expect(planBlocks(plan)).toEqual([
      { section: 0, from: 0, to: 2400 },
      { section: 1, from: 2400, to: 4200 },
      { section: "review", from: 4200, to: 4800 },
    ]);
  });

  it("chooses readable tick steps", () => {
    expect(ticks(7200)).toEqual([0, 1800, 3600, 5400, 7200]);
    expect(ticks(3000)).toEqual([0, 600, 1200, 1800, 2400, 3000]);
    expect(ticks(600)).toEqual([0, 300, 600]);
  });
});
