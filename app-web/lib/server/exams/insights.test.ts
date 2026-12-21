import { describe, expect, it, vi } from "vitest";
import { analyseSession } from "@/lib/domain/exam-analytics/analyse";
import { qid, trail } from "@/tests/helpers/exam-trail";
import type { CoachView } from "./coach";
import type { MockSessionOf } from "./mock-store";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/content/loader", () => ({
  getQuestionById: (id: string) => ({ id, subtopicId: "phy.topic", correctOptionId: "a", options: [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }] }),
}));
const { latestPacingDrill, sameSubjects, trendFor } = await import("./insights");

type Session = MockSessionOf<string>;

/** A marked session built from a hand-made trail; `day` sets when it was submitted. */
function session(id: string, day: number, build: (t: ReturnType<typeof trail>) => void, kind = "full"): Session {
  const t = trail([{ subjectId: "phy", count: 30 }], 30);
  build(t);
  const input = t.input({ submitAt: t.clock });
  const shift = (iso: string) => new Date(Date.parse(iso) + day * 86_400_000).toISOString();
  return {
    id,
    kind,
    sections: input.sections.map((s) => ({ subjectId: s.subjectId, questionIds: s.questionIds })),
    startedAt: shift(input.startedAt),
    deadline: shift(input.deadline),
    submittedAt: shift(input.submittedAt),
    answers: input.answers,
    flagged: [],
    shortfall: [],
    marks: input.marks,
    events: input.events?.map((e) => ({ ...e, t: shift(e.t) })),
  };
}
const slow = (t: ReturnType<typeof trail>) => t.run("phy", 1, 20, 40).visit(qid("phy", 21), 240, ["a"]).visit(qid("phy", 22), 250, ["b"]).visit(qid("phy", 23), 260, ["a"]);
const steady = (t: ReturnType<typeof trail>) => t.run("phy", 1, 30, 55);

function viewOf(s: Session): CoachView {
  const ids = s.sections[0].questionIds;
  const analysis = analyseSession({
    startedAt: s.startedAt,
    deadline: s.deadline,
    submittedAt: s.submittedAt!,
    sections: [{ subjectId: "phy", name: "Physics", questionIds: ids, weight: 1 }],
    questions: Object.fromEntries(ids.map((q) => [q, { subtopicId: "t", correctOptionId: "a" }])),
    answers: s.answers,
    marks: s.marks!,
    events: s.events,
  });
  return { analysis } as CoachView;
}
const src = { today: "2026-12-10", view: viewOf, label: () => "Your last mock", examPace: () => 40 };

describe("latestPacingDrill", () => {
  it("offers the drill from the latest timed paper while it is recent", () => {
    const drill = latestPacingDrill([session("old", 0, steady), session("new", 3, slow)], src);
    expect(drill?.sessionId).toBe("new");
    expect(drill?.subjectId).toBe("phy");
  });

  it("treats older trouble as fixed when the latest paper was well paced", () => {
    expect(latestPacingDrill([session("old", 0, slow), session("new", 3, steady)], src)).toBeNull();
  });

  it("lets a suggestion lapse after two weeks", () => {
    expect(latestPacingDrill([session("new", 3, slow)], { ...src, today: "2026-12-30" })).toBeNull();
  });
});

describe("trendFor", () => {
  it("compares only papers of the same kind and subjects, up to the one under review", () => {
    const a = session("a", 0, slow);
    const b = session("b", 1, steady, "subject");
    const c = session("c", 2, steady);
    const d = session("d", 3, slow);
    const points = trendFor([d, c, b, a], c, sameSubjects);
    expect(points.map((p) => p.sessionId)).toEqual(["a", "c"]);
    expect(points[1].blanks).toBe(0);
  });
});
