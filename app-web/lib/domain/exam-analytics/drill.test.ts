import { describe, expect, it } from "vitest";
import { closeDrill, DRILL_RECORDS_KEPT, drillDoneOn, drillPace, drillScore, drillVerdict, markDrill, openDrill, summariseDrill, withDrill, type DrillState } from "./drill";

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

describe("drill records", () => {
  const rec = (on: string, subjectId = "sec.physics", seconds = 40) => ({ on, subjectId, seconds });

  it("keeps the newest first and only the last twenty", () => {
    let list = withDrill(undefined, rec("2026-12-01"));
    for (let d = 2; d <= 25; d++) list = withDrill(list, rec(`2026-12-${String(d).padStart(2, "0")}`));
    expect(list).toHaveLength(DRILL_RECORDS_KEPT);
    expect(list[0]!.on).toBe("2026-12-25");
  });

  it("knows a drill in a subject was done today, and only that subject and day", () => {
    const list = [rec("2026-12-22"), rec("2026-12-21", "sec.chemistry")];
    expect(drillDoneOn(list, "sec.physics", "2026-12-22")).toBe(true);
    expect(drillDoneOn(list, "sec.physics", "2026-12-23")).toBe(false);
    expect(drillDoneOn(list, "sec.chemistry", "2026-12-22")).toBe(false);
    expect(drillDoneOn(undefined, "sec.physics", "2026-12-22")).toBe(false);
  });
});

describe("the drill's score", () => {
  const opened = openDrill<DrillState>({}, { id: "d1", subjectId: "sec.physics", questionIds: ["q1", "q2", "q3"] });

  it("counts the marks written down as each answer was graded", () => {
    let state = markDrill(opened, "d1", "q1", true);
    state = markDrill(state, "d1", "q2", false);
    state = markDrill(state, "d1", "q3", true);
    const closed = closeDrill(state, "d1", "2026-12-24", 40)!;
    expect(closed.drills).toEqual([{ on: "2026-12-24", subjectId: "sec.physics", seconds: 40, right: 2, of: 3 }]);
    expect(closed.openDrills).toEqual([]);
    expect(closeDrill(closed, "d1", "2026-12-24", 40)).toBeNull();
  });

  it("keeps the first answer to a question and ignores questions and drills it does not know", () => {
    const state = markDrill(opened, "d1", "q1", false);
    expect(markDrill(state, "d1", "q1", true)).toBe(state);
    expect(markDrill(state, "d1", "q9", true)).toBe(state);
    expect(markDrill(state, "d2", "q2", true)).toBe(state);
  });

  it("does not keep a drill with questions left", () => {
    expect(closeDrill(markDrill(opened, "d1", "q1", true), "d1", "2026-12-24", 40)).toBeNull();
  });

  it("keeps a few open at once and drops the oldest", () => {
    let state = opened;
    for (const id of ["d2", "d3", "d4"]) state = openDrill(state, { id, subjectId: "sec.physics", questionIds: ["q1"] });
    expect(state.openDrills!.map((d) => d.id)).toEqual(["d4", "d3", "d2"]);
  });

  it("puts the score in words, and says nothing for old or impossible ones", () => {
    const base = { on: "2026-12-24", subjectId: "sec.physics", seconds: 40 };
    expect(drillScore({ ...base, right: 8, of: 10 })).toBe("8 of 10 right");
    expect(drillScore(base)).toBeNull();
    expect(drillScore({ ...base, right: 11, of: 10 })).toBeNull();
  });
});
