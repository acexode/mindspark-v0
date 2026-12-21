import { describe, expect, it } from "vitest";
import { qid, trail } from "@/tests/helpers/exam-trail";
import { analyseSession } from "./analyse";
import { pacingDrill, pacingIsFresh } from "./pacing";

const opts = { sessionId: "m1", paperLabel: "Your last mock", examPace: 40 };

describe("pacingDrill", () => {
  it("offers a drill in the subject where questions held the student up, at the plan's pace", () => {
    // 30 Physics questions in 30 minutes: three took 4 minutes each, so time ran out with blanks.
    const t = trail([{ subjectId: "phy", count: 30 }], 30).run("phy", 1, 20, 40).visit(qid("phy", 21), 240, ["a"]).visit(qid("phy", 22), 250, ["b"]).visit(qid("phy", 23), 260, ["a"]);
    const drill = pacingDrill(analyseSession(t.input({ submitAt: 1800 })), opts);
    expect(drill).not.toBeNull();
    expect(drill!.kind).toBe("sinks");
    expect(drill!.subjectId).toBe("phy");
    expect(drill!.count).toBe(10);
    expect(drill!.seconds % 5).toBe(0);
    expect(drill!.reason).toBe("Your last mock: 3 questions took 4 minutes or more each.");
    expect(drill!.minutes).toBeGreaterThan(5);
  });

  it("names rushed wrong answers with the time they came under", () => {
    const t = trail([{ subjectId: "chm", count: 20 }], 30).run("chm", 1, 15, 60).visit(qid("chm", 16), 5, ["b"]).visit(qid("chm", 17), 6, ["c"]).visit(qid("chm", 18), 4, ["b"]).run("chm", 19, 20, 60);
    const drill = pacingDrill(analyseSession(t.input()), opts);
    expect(drill?.kind).toBe("rushed");
    expect(drill?.reason).toBe("Your last mock: 3 wrong answers came in under 20 seconds each.");
  });

  it("offers nothing when the paper's pacing was fine, or the paper has no timing", () => {
    const t = trail([{ subjectId: "bio", count: 20 }], 30).run("bio", 1, 20, 45, [3, 9]);
    expect(pacingDrill(analyseSession(t.input()), opts)).toBeNull();
    expect(pacingDrill(analyseSession(t.input({ noEvents: true })), opts)).toBeNull();
  });

  it("ignores findings that a drill does not fix, such as blanks", () => {
    const t = trail([{ subjectId: "eng", count: 20 }], 30).run("eng", 1, 12, 45);
    const a = analyseSession(t.input());
    expect(a.findings.some((f) => f.kind === "blanks")).toBe(true);
    expect(pacingDrill(a, opts)).toBeNull();
  });
});

describe("pacingIsFresh", () => {
  it("keeps a paper's suggestion for two weeks", () => {
    expect(pacingIsFresh("2026-12-01T10:00:00Z", "2026-12-15")).toBe(true);
    expect(pacingIsFresh("2026-12-01T10:00:00Z", "2026-12-16")).toBe(false);
  });
});
