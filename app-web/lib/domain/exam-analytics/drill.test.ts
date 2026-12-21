import { describe, expect, it } from "vitest";
import { drillPace, drillVerdict, summariseDrill } from "./drill";

describe("drillPace", () => {
  it("takes whole seconds within bounds and falls back to the exam pace", () => {
    expect(drillPace("45", 40)).toBe(45);
    expect(drillPace("44.6", 40)).toBe(45);
    expect(drillPace("3", 40)).toBe(15);
    expect(drillPace("9999", 40)).toBe(180);
    expect(drillPace("soon", 40)).toBe(40);
    expect(drillPace(undefined, 39.6)).toBe(40);
  });
});

describe("summariseDrill", () => {
  const results = [
    { seconds: 30, correct: true },
    { seconds: 45, correct: false },
    { seconds: 60, correct: true },
    { seconds: 20, correct: true },
  ];

  it("counts right answers within the pace", () => {
    expect(summariseDrill(results, 45)).toEqual({ answered: 4, right: 3, withinPace: 3, rightWithinPace: 2, averageSeconds: 39 });
  });

  it("says how the pace went, and warns when far too quick", () => {
    expect(drillVerdict(summariseDrill(results, 45), 45)).toBe("3 of 4 answers came within 45 seconds, and 2 of those were right.");
    const quick = summariseDrill([{ seconds: 5, correct: false }], 45);
    expect(drillVerdict(quick, 45)).toMatch(/^Every answer came within 45 seconds, and 0 of those were right\. You averaged well under/);
    expect(drillVerdict(summariseDrill([], 45), 45)).toBe("No answers yet.");
  });
});
