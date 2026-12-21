import { describe, expect, it } from "vitest";
import { trail } from "@/tests/helpers/exam-trail";
import { analyseSession } from "./analyse";
import type { CoachAnalysis, Finding, FindingKind, TimePlan } from "./types";
import { copyFor, formatMarks, headline } from "./wording";

const names = { phy: "Physics", eng: "Use of English" };
const plan: TimePlan = { rows: [{ subjectId: "phy", name: "Physics", questions: 40, minutes: 30, secondsPerQuestion: 47, usedMinutes: 35 }], reviewMinutes: 10, totalMinutes: 120, reason: "" };
const finding = (kind: FindingKind, facts: Record<string, number>, extra: Partial<Finding> = {}): Finding => ({ kind, tone: "fix", marksAtStake: 4.5, questionIds: [], subjectId: "phy", facts, reason: "", ...extra });
const unit = { one: "mark", many: "marks" };

describe("copyFor", () => {
  it("gives a rushed finding a timed drill at the planned pace, rounded to five seconds", () => {
    const c = copyFor(finding("rushed", { count: 3, medianSeconds: 42, underSeconds: 14 }), names, plan);
    expect(c.title).toBe("3 wrong answers came too fast");
    expect(c.action).toBe("Practise 10 timed Physics questions at 45 seconds each, and use the time on every one.");
    expect(c.drill).toEqual({ subjectId: "phy", count: 10, seconds: 45 });
  });

  it("says plainly how many changes went each way", () => {
    const c = copyFor(finding("changes", { changes: 7, rightToWrong: 5, wrongToRight: 1, wrongToWrong: 1 }), names, plan);
    expect(c.body).toBe("You changed 7 answers; 5 of those changes made them wrong and 1 made it right.");
    const keep = copyFor(finding("changes", { changes: 4, rightToWrong: 1, wrongToRight: 3, wrongToWrong: 0 }, { tone: "keep" }), names, plan);
    expect(keep.title).toBe("Your second looks earned marks");
  });

  it("sets a move-on point for time sinks from the plan", () => {
    const c = copyFor(finding("sinks", { count: 2, extraMinutes: 6, stillWrong: 1, longestSeconds: 260 }), names, plan);
    expect(c.action).toMatch(/^When a question passes 95 seconds/);
    expect(c.body).toBe("Between them they took 6 minutes more than your usual pace, the longest 4 min, and 1 still ended wrong.");
  });

  it("words every kind without exclamation marks", () => {
    const kinds: Array<[FindingKind, Record<string, number>]> = [
      ["fatigue", { firstPercent: 70, lastPercent: 48, lastAnswered: 30, quarterMinutes: 30 }],
      ["skipped-strengths", { count: 1 }],
      ["blanks", { count: 4, timedOut: 1 }],
      ["avoidable", { count: 2, rushed: 1, changed: 1 }],
    ];
    for (const [kind, facts] of kinds) {
      const c = copyFor(finding(kind, facts), names, null);
      expect(`${c.title} ${c.body} ${c.action}`).not.toMatch(/!/);
      expect(c.action.length).toBeGreaterThan(10);
    }
    expect(copyFor(finding("blanks", { count: 4, timedOut: 1 }), names, null).title).toBe("Time ran out with 4 blanks");
  });
});

describe("headline", () => {
  const analysis = (findings: Finding[], hasEvents = true): CoachAnalysis => ({ hasEvents, capped: false, secondsAllowed: 0, secondsUsed: 0, spans: [], sections: [], quarters: [], findings, plan, sinkIds: [] });

  it("names the gap to target and the quickest win", () => {
    const h = headline(analysis([finding("changes", { changes: 6, rightToWrong: 4, wrongToRight: 1, wrongToWrong: 1 })]), { value: 198, target: 220, targetLabel: "your target of 220" }, names, unit);
    expect(h.line).toBe("22 marks short of your target of 220. Your quickest win is trusting your first answer: about 4.5 marks on this paper.");
    expect(h.atStake).toBe(4.5);
  });

  it("says coaching starts next time for a session with no events", () => {
    const h = headline(analysis([], false), { value: 230, target: 220, targetLabel: "your target of 220" }, names, unit);
    expect(h.line).toBe("That meets your target of 220. Coaching on how you used your time starts from your next paper.");
  });

  it("works end to end on a session with no events", () => {
    const input = trail([{ subjectId: "phy", count: 3 }], 20).run("phy", 1, 3, 30).input({ noEvents: true });
    const h = headline(analyseSession(input), { value: 3, target: null, targetLabel: "" }, names, unit);
    expect(h.line).toBe("Coaching on how you used your time starts from your next paper.");
  });

  it("formats marks to one decimal place only when needed", () => {
    expect(formatMarks(4)).toBe("4");
    expect(formatMarks(4.25)).toBe("4.3");
  });
});
