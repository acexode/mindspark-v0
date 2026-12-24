import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { loadConstructions } from "@/lib/content/constructions-load";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { DEFAULT_STUDENT_PROFILE } from "@/lib/domain/student/types";

vi.mock("server-only", () => ({}));
const { applyFinish, judge } = await import("./construct");

const task = loadConstructions(path.join(process.cwd(), "content")).constructions[0]!;

describe("judging on the server", () => {
  it("passes the real construction", () => {
    expect(judge(task, task.solution).status).toBe("done");
  });
  it("refuses a tool the task does not allow, even when the drawing is right", () => {
    const cheat = [...task.start, { id: "m", k: "mid" as const, a: "A", b: "B" }, { id: "p", k: "perp" as const, p: "m", l: "AB" }];
    expect(judge(task, cheat).status).toBe("empty");
  });
  it("does not take the browser's word for what was given", () => {
    const faked = task.solution.filter((o) => o.id !== "c1").concat({ id: "c1", k: "arc", c: "A", r: { len: 2 }, given: true });
    expect(judge(task, faked).status).not.toBe("done");
  });
});

describe("recording", () => {
  it("adds to mastery once, with one evidence event of its own kind", () => {
    const into: EvidenceEvent[] = [];
    const first = applyFinish(DEFAULT_STUDENT_PROFILE, task, "2026-12-22", into);
    const second = applyFinish(first.profile, task, "2026-12-22", into);
    expect(first.finish.counted).toBe(true);
    expect(second.finish.counted).toBe(false);
    expect(into).toHaveLength(1);
    expect(into[0]).toMatchObject({ k: "answer", src: "construction", q: task.id, sub: task.subtopicId, ok: true });
    expect(second.profile.mastery[task.subtopicId]?.evidenceCount).toBe(1);
    expect(second.profile.answeredQuestionIds).toEqual(DEFAULT_STUDENT_PROFILE.answeredQuestionIds);
    // The first look at the content index reads every file.
  }, 30_000);
  it("counts on the junior lesson for a junior student", () => {
    const into: EvidenceEvent[] = [];
    const angle = { ...task, alsoOn: ["sec.mathematics.jss-shapes-and-graphs.ruler-and-compasses"] };
    applyFinish({ ...DEFAULT_STUDENT_PROFILE, classLevel: "JSS1" }, angle, "2026-12-22", into);
    expect(into[0]).toMatchObject({ sub: "sec.mathematics.jss-shapes-and-graphs.ruler-and-compasses" });
  }, 30_000);
  it("adds nothing when every step was showing", () => {
    const into: EvidenceEvent[] = [];
    const seen = { ...DEFAULT_STUDENT_PROFILE, constructions: { [task.id]: { steps: task.steps.length } } };
    const { profile, finish } = applyFinish(seen, task, "2026-12-22", into);
    expect(finish).toEqual({ counted: false, guided: true });
    expect(into).toEqual([]);
    expect(profile.mastery).toEqual({});
  });
});
