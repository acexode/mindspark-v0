import { describe, expect, it } from "vitest";
import { addDays, defaultExamDate, dueReviews, MAX_RECENT, recordEvidence, scheduleReview } from "./evidence";

describe("recordEvidence", () => {
  it("counts attempts and keeps the newest first, capped", () => {
    let stats = {};
    for (let i = 0; i < MAX_RECENT + 5; i++) stats = recordEvidence(stats, "utme.x.a", i % 2 === 0, "2027-01-01", "p");
    const line = (stats as Record<string, { attempts: number; correct: number; recent: unknown[] }>)["utme.x.a"];
    expect(line.attempts).toBe(MAX_RECENT + 5);
    expect(line.correct).toBe(Math.ceil((MAX_RECENT + 5) / 2));
    expect(line.recent).toHaveLength(MAX_RECENT);
  });
});

describe("scheduleReview", () => {
  it("brings a wrong answer back tomorrow, then after 3 and 7 days, then clears it", () => {
    let q = scheduleReview([], "q1", false, "2027-01-01");
    expect(q).toEqual([{ questionId: "q1", dueOn: "2027-01-02", step: 1 }]);
    q = scheduleReview(q, "q1", true, "2027-01-02");
    expect(q[0]).toMatchObject({ dueOn: "2027-01-05", step: 3 });
    q = scheduleReview(q, "q1", true, "2027-01-05");
    expect(q[0]).toMatchObject({ dueOn: "2027-01-12", step: 7 });
    q = scheduleReview(q, "q1", true, "2027-01-12");
    expect(q).toEqual([]);
  });

  it("starts over after another mistake and ignores right answers to questions not in review", () => {
    const q = scheduleReview([{ questionId: "q1", dueOn: "2027-01-05", step: 3 }], "q1", false, "2027-01-05");
    expect(q).toEqual([{ questionId: "q1", dueOn: "2027-01-06", step: 1 }]);
    expect(scheduleReview([], "q2", true, "2027-01-05")).toEqual([]);
  });

  it("lists only what is due, oldest first", () => {
    const due = dueReviews(
      [
        { questionId: "b", dueOn: "2027-01-03", step: 1 },
        { questionId: "a", dueOn: "2027-01-01", step: 1 },
        { questionId: "c", dueOn: "2027-01-09", step: 3 },
      ],
      "2027-01-03",
    );
    expect(due.map((d) => d.questionId)).toEqual(["a", "b"]);
  });
});

describe("defaultExamDate", () => {
  it("puts SS3 in the coming April and SS2 a year later", () => {
    expect(defaultExamDate("SS3", "2026-12-12")).toBe("2027-04-15");
    expect(defaultExamDate("SS2", "2026-12-12")).toBe("2028-04-15");
    expect(defaultExamDate("SS3", "2027-02-01")).toBe("2027-04-15");
  });

  it("moves on once this year's exam window has passed", () => {
    expect(defaultExamDate("SS3", "2027-05-20")).toBe("2028-04-15");
  });

  it("adds days across month ends", () => {
    expect(addDays("2027-01-30", 3)).toBe("2027-02-02");
  });
});
