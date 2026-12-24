import { describe, expect, it } from "vitest";
import { normaliseSchool } from "./branding";
import { narrate } from "./narrative";
import { activitySummary, evidenceLevel, overallMastery, pickFocusTopics } from "./summary";
import type { ReportData } from "./types";

const base: ReportData = {
  studentName: "Amaka",
  classLabel: "SS2",
  levelLabel: "Secondary school",
  undergraduate: false,
  today: "2026-12-14",
  subjects: [
    { id: "a", name: "Biology", accent: "#000", mastery: 78, state: "proficient", answered: 40, practised: 6, total: 10 },
    { id: "b", name: "Chemistry", accent: "#000", mastery: 30, state: "exploring", answered: 12, practised: 2, total: 10 },
  ],
  overall: 54,
  startedCount: 2,
  answeredTotal: 52,
  streak: 3,
  studyHours: null,
  activity: { activeDays: 12, answered: 52, accuracy: 71, weeks: [] },
  focus: [{ subjectName: "Chemistry", topicName: "Acids and bases", mastery: 32 }],
  mistakesOpen: 4,
  utme: null,
  ssce: null,
};

describe("activitySummary", () => {
  it("counts active days and answers over 30 days, and splits four weeks", () => {
    const log = {
      "2026-12-14": { answered: 10, correct: 7, lessons: 0 },
      "2026-12-05": { answered: 5, correct: 5, lessons: 1 },
      "2026-11-20": { answered: 0, correct: 0, lessons: 2 },
      "2026-10-01": { answered: 99, correct: 99, lessons: 0 },
    };
    const summary = activitySummary(log, "2026-12-14");
    expect(summary.activeDays).toBe(3);
    expect(summary.answered).toBe(15);
    expect(summary.accuracy).toBe(80);
    expect(summary.weeks.map((w) => w.answered)).toEqual([0, 0, 5, 10]);
    expect(summary.weeks[3].label).toBe("This week");
  });

  it("reports no accuracy when nothing was answered", () => {
    expect(activitySummary({}, "2026-12-14").accuracy).toBeNull();
  });
});

describe("pickFocusTopics", () => {
  const topic = (subjectName: string, topicName: string, mastery: number, practised = 1) => ({ subjectName, topicName, mastery, practised });
  it("takes only started topics below proficient, lowest first, at most two per subject", () => {
    const picked = pickFocusTopics([
      topic("Maths", "A", 10),
      topic("Maths", "B", 20),
      topic("Maths", "C", 30),
      topic("Physics", "D", 40),
      topic("Physics", "E", 70),
      topic("Chem", "F", 5, 0),
    ]);
    expect(picked.map((t) => t.topicName)).toEqual(["A", "B", "D"]);
  });
  it("stops at the limit", () => {
    const many = Array.from({ length: 10 }, (_, i) => topic(`S${i}`, `T${i}`, i));
    expect(pickFocusTopics(many, 3)).toHaveLength(3);
  });
});

describe("evidence and mastery", () => {
  it("grades the amount of evidence", () => {
    expect([evidenceLevel(0), evidenceLevel(5), evidenceLevel(20)]).toEqual(["none", "thin", "enough"]);
  });
  it("averages mastery", () => {
    expect(overallMastery([])).toBe(0);
    expect(overallMastery([78, 30])).toBe(54);
  });
});

describe("narrate", () => {
  it("speaks to the student", () => {
    const n = narrate(base, "student");
    expect(n.headline).toContain("You are averaging 54%");
    expect(n.lines.map((l) => l.text).join(" ")).toContain("Your strongest: Biology (78%)");
  });
  it("speaks about the student for a parent, without second person", () => {
    const n = narrate(base, "parent");
    const text = [n.headline, ...n.lines.map((l) => l.text)].join(" ");
    expect(n.headline).toMatch(/^Amaka has answered \d+ questions across \d+ subjects$/);
    expect(text).toContain("Amaka has studied on 12 of the last 30 days");
    expect(text).not.toMatch(/\byou\b/i);
  });
  it("says so when nothing has been answered", () => {
    const empty = { ...base, answeredTotal: 0 };
    expect(narrate(empty, "parent").headline).toContain("has not answered any questions");
  });
  it("warns that thin evidence will move", () => {
    const thin = { ...base, answeredTotal: 8 };
    expect(narrate(thin, "parent").lines.some((l) => l.kind === "note")).toBe(true);
  });
});

describe("normaliseSchool", () => {
  const png = "data:image/png;base64,iVBORw0KGgo=";
  it("keeps a clean name and a small image", () => {
    expect(normaliseSchool({ name: "  Unity   College ", logo: png })).toEqual({ name: "Unity College", logo: png });
  });
  it("clears the branding when the name is empty", () => {
    expect(normaliseSchool({ name: "   ", logo: png })).toBeNull();
  });
  it("drops a logo that is not a safe image data URL", () => {
    expect(normaliseSchool({ name: "X", logo: "data:image/svg+xml;base64,AAAA" })).toEqual({ name: "X" });
    expect(normaliseSchool({ name: "X", logo: "https://evil.example/a.png" })).toEqual({ name: "X" });
    expect(normaliseSchool({ name: "X", logo: `data:image/png;base64,${"A".repeat(170_000)}` })).toEqual({ name: "X" });
  });
});

describe("calibration on the report", () => {
  const calibration = {
    rated: 40,
    levels: [
      { level: 1 as const, label: "Guessing", count: 10, correct: 4, accuracy: 40 },
      { level: 2 as const, label: "Fairly sure", count: 5, correct: 3, accuracy: 60 },
      { level: 3 as const, label: "Very sure", count: 25, correct: 21, accuracy: 84 },
    ],
  };

  it("adds one line for the student and one, by name, for a parent", () => {
    expect(narrate({ ...base, calibration }, "student").lines.map((l) => l.text)).toContain("When you say you're very sure, you're right 84% of the time.");
    expect(narrate({ ...base, calibration }, "parent").lines.map((l) => l.text)).toContain("When Amaka is very sure of an answer, the answer is right 84% of the time.");
  });

  it("adds nothing before there are enough rated answers", () => {
    expect(narrate({ ...base, calibration: null }, "student").lines.some((l) => l.text.includes("sure"))).toBe(false);
  });
});
