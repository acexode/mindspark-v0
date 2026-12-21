import { describe, expect, it } from "vitest";
import { qid, trail } from "@/tests/helpers/exam-trail";
import { analyseSession, MAX_FINDINGS, rankFindings } from "./analyse";
import { buildContext } from "./context";
import { timePlan } from "./time-plan";
import { EVENT_CAP, type Finding, type MockEvent } from "./types";

describe("time plan", () => {
  it("gives slower subjects more time and fits the paper less a review buffer", () => {
    const t = trail([{ subjectId: "eng", count: 60 }, { subjectId: "phy", count: 40 }], 120).run("eng", 1, 60, 30).run("phy", 1, 40, 60);
    const plan = timePlan(buildContext(t.input()))!;
    expect(plan.reviewMinutes).toBe(10);
    expect(plan.totalMinutes).toBe(120);
    const [eng, phy] = plan.rows;
    expect(phy.secondsPerQuestion).toBeGreaterThan(eng.secondsPerQuestion);
    expect(Math.abs(eng.minutes + phy.minutes + plan.reviewMinutes - 120)).toBeLessThanOrEqual(1);
    expect(eng.usedMinutes).toBe(30);
    expect(phy.usedMinutes).toBe(40);
  });

  it("holds a very slow subject to a third over an even share", () => {
    const t = trail([{ subjectId: "eng", count: 10 }, { subjectId: "phy", count: 10 }], 40).run("eng", 1, 10, 20).run("phy", 1, 10, 400);
    const plan = timePlan(buildContext(t.input({ submitAt: 2400 })))!;
    const [eng, phy] = plan.rows;
    expect(phy.secondsPerQuestion / eng.secondsPerQuestion).toBeCloseTo(1.35 / 0.75, 1);
  });

  it("explains a one-subject plan by its pace", () => {
    const t = trail([{ subjectId: "bio", count: 50 }], 50).run("bio", 1, 50, 40);
    const plan = timePlan(buildContext(t.input()))!;
    expect(plan.rows).toHaveLength(1);
    expect(plan.reason).toMatch(/^At \d+ seconds a question/);
  });
});

describe("analyseSession", () => {
  function busyPaper() {
    return trail([{ subjectId: "phy", count: 20, weight: 2.5, mastery: 70 }], 20)
      .run("phy", 1, 10, 40)
      .visit(qid("phy", 11), 5, ["b"])
      .visit(qid("phy", 12), 6, ["b"])
      .visit(qid("phy", 13), 40, ["a", "b"])
      .visit(qid("phy", 14), 40, ["a", "c"])
      .visit(qid("phy", 15), 40, ["b", "c"])
      .visit(qid("phy", 16), 240, ["a"]);
  }

  it("ranks findings by marks at stake and keeps at most six", () => {
    const a = analyseSession(busyPaper().input());
    expect(a.hasEvents).toBe(true);
    expect(a.findings.length).toBeGreaterThanOrEqual(3);
    expect(a.findings.length).toBeLessThanOrEqual(MAX_FINDINGS);
    const stakes = a.findings.map((f) => f.marksAtStake);
    expect(stakes).toEqual([...stakes].sort((x, y) => y - x));
    expect(a.findings.every((f) => f.reason.length > 20)).toBe(true);
    expect(a.sinkIds).toEqual([qid("phy", 16)]);
    expect(a.plan?.rows[0].subjectId).toBe("phy");
  });

  const f = (tone: Finding["tone"], marksAtStake: number, questionIds: string[] = []): Finding => ({ kind: "changes", tone, marksAtStake, questionIds, facts: {}, reason: "" });

  it("puts every habit to fix before a habit to keep, and caps the list", () => {
    expect(rankFindings([f("keep", 5), f("fix", 2), f("fix", 3)]).map((x) => [x.tone, x.marksAtStake])).toEqual([
      ["fix", 3],
      ["fix", 2],
      ["keep", 5],
    ]);
    expect(rankFindings(Array.from({ length: 9 }, (_, i) => f("fix", i)))).toHaveLength(MAX_FINDINGS);
  });

  it("drops a finding about mostly the same questions as a bigger one", () => {
    const ranked = rankFindings([f("fix", 4, ["q1", "q2", "q3", "q4", "q5"]), f("fix", 6, ["q1", "q2", "q3", "q4", "q9"]), f("fix", 1, ["q1", "q7"])]);
    expect(ranked.map((x) => x.marksAtStake)).toEqual([6, 1]);
  });

  it("still works on an old session with no events, and says so", () => {
    const a = analyseSession(busyPaper().input({ noEvents: true }));
    expect(a.hasEvents).toBe(false);
    expect(a.spans).toEqual([]);
    expect(a.quarters).toEqual([]);
    expect(a.plan).toBeNull();
    expect(a.sinkIds).toEqual([]);
    // Only what the answers alone can show: blanks.
    expect(a.findings.map((f) => f.kind).sort()).toEqual(["skipped-strengths"]);
  });

  it("flags a trail that reached the cap", () => {
    const input = busyPaper().input();
    const filler = Array.from({ length: EVENT_CAP }, (): MockEvent => ({ t: input.startedAt, q: qid("phy", 1), e: "flag" }));
    expect(analyseSession({ ...input, events: filler }).capped).toBe(true);
    expect(analyseSession(input).capped).toBe(false);
  });
});
