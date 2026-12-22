import { describe, expect, it } from "vitest";
import type { MasteryMap, MasteryRecord } from "@/lib/domain/mastery/mastery";
import type { RecommendationCandidate } from "@/lib/domain/recommendations/recommend";
import { buildWeekPlan, keptSessions, type PlanInput } from "./schedule";
import { phaseFor, subjectQueue, subjectWeight } from "./priorities";
import { applyMark, normaliseSettings } from "./settings";
import type { PlannerSettings, PlannerSubject, WeekPlan } from "./types";

// 2026-12-16 is a Wednesday.
const TODAY = "2026-12-16";

function candidate(subject: string, n: number, extra: Partial<RecommendationCandidate> = {}): RecommendationCandidate {
  return {
    subtopicId: `sec.${subject}.t${Math.ceil(n / 3)}.s${n}`,
    subtopicName: `${subject} unit ${n}`,
    topicId: `sec.${subject}.t${Math.ceil(n / 3)}`,
    topicName: `${subject} topic ${Math.ceil(n / 3)}`,
    subjectId: `sec.${subject}`,
    subjectName: subject,
    subjectSlug: subject,
    topicSlug: `t${Math.ceil(n / 3)}`,
    subtopicSlug: `s${n}`,
    prerequisites: [],
    hasLesson: true,
    questionCount: 10,
    ...extra,
  };
}

function subject(name: string, count = 9): PlannerSubject {
  return { id: `sec.${name}`, name, slug: name, accent: "#123456", candidates: Array.from({ length: count }, (_, i) => candidate(name, i + 1)) };
}

function record(subtopicId: string, score: number, lastPractisedAt = `${TODAY}T08:00:00.000Z`): MasteryRecord {
  return { subtopicId, score, state: "developing", evidenceCount: 5, lastPractisedAt };
}

function masteryFor(s: PlannerSubject, score: number): MasteryMap {
  return Object.fromEntries(s.candidates.map((c) => [c.subtopicId, record(c.subtopicId, score)]));
}

const settings = (over: Partial<PlannerSettings> = {}): PlannerSettings => ({
  examDate: "2027-05-10",
  subjectExamDates: {},
  dayMinutes: [60, 60, 60, 60, 60, 120, 0],
  updatedAt: "",
  ...over,
});

const plan = (over: Partial<PlanInput> = {}) =>
  buildWeekPlan({ today: TODAY, settings: settings(), subjects: [subject("maths"), subject("physics")], mastery: {}, marks: {}, ...over });

describe("buildWeekPlan", () => {
  it("gives a course with a higher CGPA priority more of the week, and says why", () => {
    const heavy = { ...subject("heavy"), gradePriority: { factor: 1.3, note: "4 units with room to improve." } };
    const light = { ...subject("light"), gradePriority: { factor: 0.8, note: "" } };
    const week = plan({ subjects: [heavy, light] });
    const share = (id: string) => week.shares.find((s) => s.subjectId === id)!;
    expect(share("sec.heavy").slots).toBeGreaterThan(share("sec.light").slots);
    expect(share("sec.heavy").reason).toContain("4 units with room to improve.");
  });

  it("lays out Monday to Sunday with today flagged and rest days noted", () => {
    const week = plan();
    expect(week.days.map((d) => d.label)).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
    expect(week.days[2].isToday).toBe(true);
    expect(week.days[0].past).toBe(true);
    expect(week.days[6].note).toBe("Rest day");
    expect(week.days[5].slots).toHaveLength(4);
  });

  it("gives every slot a reason and a link", () => {
    for (const slot of plan().days.flatMap((d) => d.slots)) {
      expect(slot.reason.length).toBeGreaterThan(10);
      expect(slot.href.startsWith("/")).toBe(true);
    }
  });

  it("leans toward the weaker subject", () => {
    const maths = subject("maths");
    const physics = subject("physics");
    const week = plan({ subjects: [maths, physics], mastery: { ...masteryFor(maths, 85), ...masteryFor(physics, 20) } });
    const count = (id: string) => week.days.flatMap((d) => d.slots).filter((s) => s.subjectId === id).length;
    expect(count("sec.physics")).toBeGreaterThan(count("sec.maths"));
    expect(week.shares[0].subjectId).toBe("sec.physics");
    expect(week.shares[0].reason).toContain("weakest subject");
  });

  it("repairs weak subtopics before anything else when the exam is close", () => {
    const maths = subject("maths");
    const weak = maths.candidates[4].subtopicId;
    const week = plan({ subjects: [maths], settings: settings({ examDate: "2026-12-30" }), mastery: { [weak]: record(weak, 15) } });
    const first = week.days[2].slots[0];
    expect(first.subtopicId).toBe(weak);
    expect(first.kind).toBe("revise");
    expect(first.reason).toContain("15%");
  });

  it("re-plans as mastery changes", () => {
    const maths = subject("maths");
    const before = plan({ subjects: [maths] }).days[2].slots[0];
    const after = plan({ subjects: [maths], mastery: { [before.subtopicId]: record(before.subtopicId, 90) } }).days[2].slots[0];
    expect(after.subtopicId).not.toBe(before.subtopicId);
  });

  describe("once today's sessions are kept", () => {
    const keep = (week: WeekPlan, mastery: MasteryMap = {}) => keptSessions(week, mastery, [])!;

    it("leaves today as it was after a session is studied, and says it was worked on", () => {
      const first = plan();
      const kept = keep(first);
      const [studied, other] = first.days[2].slots;
      const mastery = { [studied.subtopicId]: record(studied.subtopicId, 40) };
      expect(plan({ mastery }).days[2].slots[0].subtopicId).not.toBe(studied.subtopicId); // what used to happen
      const today = plan({ mastery, kept }).days[2].slots;
      expect(today.map((s) => s.key)).toEqual([studied.key, other.key]);
      expect(today[0]).toMatchObject({ status: null, href: studied.href });
      expect(today[0].reason).toContain("Mark it done");
      expect(today[1].reason).toBe(other.reason);
    });

    it("keeps the order when one is marked done, and brings it back when that is undone", () => {
      const first = plan();
      const kept = keep(first);
      const second = first.days[2].slots[1];
      const marks = { [TODAY]: [{ key: second.key, status: "done" as const, subjectId: second.subjectId, subtopicId: second.subtopicId, kind: second.kind, title: second.title, at: "" }] };
      const keys = first.days[2].slots.map((s) => s.key);
      const marked = plan({ kept, marks }).days[2].slots;
      expect(marked.map((s) => s.key)).toEqual(keys);
      expect(marked[1].status).toBe("done");
      expect(plan({ kept }).days[2].slots.map((s) => s.key)).toEqual(keys);
    });

    it("still adapts the days after today, without repeating today's new topics there", () => {
      const maths = subject("maths", 20);
      const first = plan({ subjects: [maths] });
      const kept = keep(first);
      const weak = maths.candidates[8].subtopicId;
      const week = plan({ subjects: [maths], kept, mastery: { [weak]: record(weak, 10) } });
      const later = week.days.slice(3).flatMap((d) => d.slots);
      expect(later.some((s) => s.subtopicId === weak && s.kind === "revise")).toBe(true);
      expect(later.some((s) => kept.some((k) => k.subtopicId === s.subtopicId))).toBe(false);
      expect(week.totals.planned).toBe(first.totals.planned);
    });

    it("replaces a kept session only when its subject is dropped", () => {
      const first = plan();
      const today = plan({ subjects: [subject("maths")], kept: keep(first) }).days[2].slots;
      expect(today).toHaveLength(2);
      expect(today.every((s) => s.subjectId === "sec.maths")).toBe(true);
    });

    it("has nothing to save when what is kept already matches", () => {
      const first = plan();
      const kept = keep(first);
      expect(keptSessions(plan({ kept }), {}, kept)).toBeNull();
    });

    it("still fills the week when today used up the only open subtopics", () => {
      const subjects = [subject("maths", 2)];
      const first = plan({ subjects });
      expect(plan({ subjects, kept: keep(first) }).totals.planned).toBe(first.totals.planned);
    });
  });

  it("keeps marked slots and does not offer the same subtopic twice that day", () => {
    const first = plan().days[2].slots[0];
    const marks = { [TODAY]: [{ key: first.key, status: "done" as const, subjectId: first.subjectId, subtopicId: first.subtopicId, kind: first.kind, title: first.title, at: "" }] };
    const today = plan({ marks }).days[2];
    expect(today.slots[0]).toMatchObject({ key: first.key, status: "done" });
    expect(today.slots.filter((s) => s.subtopicId === first.subtopicId)).toHaveLength(1);
    expect(today.slots).toHaveLength(2);
  });

  it("shows only marks on past days, and counts the rest as unmarked", () => {
    const monday = plan().days[0];
    expect(monday.slots).toHaveLength(0);
    expect(monday.unmarked).toBe(2);
  });

  it("does not count days before the planner was set up", () => {
    const week = plan({ settings: settings({ startedOn: "2026-12-15" }) });
    expect(week.days[0]).toMatchObject({ unmarked: 0, note: "Before your plan" });
    expect(week.days[1].unmarked).toBe(2);
  });

  it("stops planning a course after its own exam", () => {
    const week = plan({ settings: settings({ subjectExamDates: { "sec.maths": "2026-12-18" } }) });
    const friday = week.days[4];
    expect(friday.slots.some((s) => s.subjectId === "sec.maths")).toBe(false);
    expect(week.nextExam).toMatchObject({ date: "2026-12-18", days: 2, subjectNames: ["maths"] });
  });

  it("adds a timed quiz in the last three weeks", () => {
    const week = plan({ subjects: [subject("maths")], settings: settings({ examDate: "2027-01-02" }) });
    expect(week.days.flatMap((d) => d.slots).some((s) => s.kind === "quiz" && s.href === "/quiz/maths/subject")).toBe(true);
  });

  it("fills the week from a few open subtopics without repeating one in a day", () => {
    const week = plan({ subjects: [subject("maths", 2)], weekOf: "2026-12-21" });
    // Weekdays get both sessions; Saturday has room for four but only two different subtopics.
    expect(week.totals.planned).toBe(12);
    const saturday = week.days[5].slots;
    expect(saturday).toHaveLength(2);
    expect(new Set(saturday.map((s) => s.subtopicId)).size).toBe(2);
  });

  it("plans a later week in full", () => {
    const next = plan({ weekOf: "2026-12-21" });
    expect(next.days[0].date).toBe("2026-12-21");
    expect(next.days.some((d) => d.past || d.isToday)).toBe(false);
    expect(next.days[0].slots).toHaveLength(2);
    expect(next.totals.planned).toBe(14);
  });

  it("plans nothing when there are no subjects", () => {
    const week = plan({ subjects: [] });
    expect(week.days.flatMap((d) => d.slots)).toHaveLength(0);
    expect(week.shares).toHaveLength(0);
  });
});

describe("priorities", () => {
  it("moves through phases as the exam nears", () => {
    expect(phaseFor(null)).toBe("build");
    expect(phaseFor(60)).toBe("build");
    expect(phaseFor(30)).toBe("strengthen");
    expect(phaseFor(5)).toBe("final");
  });

  it("weights weak subjects and near exams more", () => {
    expect(subjectWeight(20, null)).toBeGreaterThan(subjectWeight(80, null));
    expect(subjectWeight(50, 7)).toBeGreaterThan(subjectWeight(50, 120));
  });

  it("brings back well-known subtopics after ten days", () => {
    const maths = subject("maths", 1);
    const id = maths.candidates[0].subtopicId;
    const items = subjectQueue({ subject: maths, mastery: { [id]: record(id, 90, "2026-11-20T10:00:00.000Z") }, today: TODAY, daysToExam: null, count: 1 });
    expect(items[0]).toMatchObject({ kind: "review" });
    expect(items[0].reason).toContain("26 days ago");
  });

  it("brings a well-known subtopic back early when a guess or a confident miss asked for it", () => {
    const maths = subject("maths", 1);
    const id = maths.candidates[0].subtopicId;
    const due = { ...record(id, 90), returnBy: TODAY };
    const items = subjectQueue({ subject: maths, mastery: { [id]: due }, today: TODAY, daysToExam: null, count: 1 });
    expect(items[0]).toMatchObject({ kind: "review" });
    expect(items[0].reason).toContain("a guess or a surprise miss");
    const later = { ...record(id, 90), returnBy: "2026-12-19" };
    const notYet = subjectQueue({ subject: maths, mastery: { [id]: later }, today: TODAY, daysToExam: null, count: 1 });
    expect(notYet[0].kind).not.toBe("review");
  });

  it("plans a stuck subtopic's root cause just before it, once", () => {
    const maths = subject("maths", 4);
    const [a, b] = maths.candidates;
    const mastery: MasteryMap = { [a.subtopicId]: record(a.subtopicId, 35), [b.subtopicId]: record(b.subtopicId, 20) };
    const withCause = { ...maths, rootCauses: { [b.subtopicId]: { subtopicId: a.subtopicId, reason: "B builds on A, and your mastery there is 35% after 5 answers." } } };
    const items = subjectQueue({ subject: withCause, mastery, today: TODAY, daysToExam: 20, count: 4 });
    expect(items.slice(0, 2).map((i) => i.candidate?.subtopicId)).toEqual([a.subtopicId, b.subtopicId]);
    expect(items[0]).toMatchObject({ kind: "revise", reason: `Before ${b.subtopicName}: B builds on A, and your mastery there is 35% after 5 answers.` });
    expect(items.filter((i) => i.candidate?.subtopicId === a.subtopicId)).toHaveLength(1);
    // Without root causes the weakest comes first as before.
    expect(subjectQueue({ subject: maths, mastery, today: TODAY, daysToExam: 20, count: 1 })[0].candidate?.subtopicId).toBe(b.subtopicId);
  });
});

describe("settings", () => {
  it("rejects past exam dates and empty weeks", () => {
    expect(normaliseSettings({ examDate: "2026-12-01", dayMinutes: [60, 0, 0, 0, 0, 0, 0] }, [], TODAY, "").ok).toBe(false);
    expect(normaliseSettings({ examDate: "2027-05-01", dayMinutes: [0, 0, 0, 0, 0, 0, 0] }, [], TODAY, "").ok).toBe(false);
  });

  it("rounds minutes to half hours and drops dates for courses not enrolled", () => {
    const result = normaliseSettings(
      { examDate: "2027-05-01", dayMinutes: [50, 0, 0, 0, 0, 0, 999], subjectExamDates: { "ug.a": "2027-02-01", "ug.x": "2027-02-01" } },
      ["ug.a"],
      TODAY,
      "",
    );
    expect(result.ok && result.settings).toMatchObject({ dayMinutes: [60, 0, 0, 0, 0, 0, 240], subjectExamDates: { "ug.a": "2027-02-01" } });
  });

  it("only marks today or earlier, and can undo", () => {
    const state = { settings: settings(), marks: {} };
    const mark = { key: "k", subjectId: "s", subtopicId: "t", kind: "learn" as const, title: "T" };
    expect(applyMark(state, mark, "done", "2026-12-17", TODAY, "")).toBe(state);
    const done = applyMark(state, mark, "done", TODAY, TODAY, "");
    expect(done.marks[TODAY]).toHaveLength(1);
    expect(applyMark(done, mark, null, TODAY, TODAY, "").marks[TODAY]).toHaveLength(0);
  });
});
