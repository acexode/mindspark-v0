import { describe, expect, it } from "vitest";
import type { ClassTopic } from "@/lib/domain/school-lists/learning";
import { daysAttention, hardTopics, usageOf, type HeadClass } from "./head";

const today = "2026-10-05"; // a Monday
const calendar = { year: "2026/2027", term: 0, startsOn: "2026-09-14", endsOn: "2026-12-18" };

describe("how a class is using Mindspark", () => {
  const on = (day: string, answered = 10, lessons = 0) => ({ [day]: { answered, correct: 0, lessons } });
  it("counts who studied in the last seven days, and nothing older or later", () => {
    expect(usageOf([on("2026-10-05"), on("2026-09-29", 0, 1), on("2026-09-28"), on("2026-10-06"), {}], today)).toEqual({ studied: 2, of: 5, answers: 2 });
  });
  it("gives no figure from fewer than three students", () => expect(usageOf([on(today), on(today)], today)).toBeNull());
});

describe("topics a year finds hard", () => {
  const t = (name: string, counted: number, behind: number, score: number | null): ClassTopic => ({ id: name, name, counted, score, behind, gettingThere: counted - behind, knows: 0 });
  const year = (levelId: string, topics: ClassTopic[]) => ({ levelId, subjects: [{ subject: "Mathematics", topics }] });
  it("low figures, or half of them behind; hardest first; three for a year", () => {
    const hard = hardTopics([year("SS2", [t("Fine", 20, 2, 70), t("Low", 20, 8, 38), t("Half", 10, 5, 45), t("Hardest", 10, 9, 20), t("Fourth", 20, 8, 39)]), year("SS3", [t("Few", 2, 2, null)])]);
    expect(hard.map((h) => [h.levelId, h.topic])).toEqual([["SS2", "Hardest"], ["SS2", "Half"], ["SS2", "Low"]]);
  });
  it("keeps the nine hardest, in the school's own order", () => {
    const hard = hardTopics(["a", "b", "c", "d"].map((l, i) => year(l, [t("x", 10, 9 - i, 20), t("y", 10, 9 - i, 20), t("z", 10, 9 - i, 20)])));
    expect(hard.map((h) => h.levelId)).toEqual(["a", "a", "a", "b", "b", "b", "c", "c", "c"]);
  });
});

describe("what wants doing", () => {
  const c = (id: string, extra: Partial<HeadClass> = {}): HeadClass => ({ id, name: `SS1 ${id}`, students: 30, register: { here: 30, late: 0, absent: 0 }, usage: { studied: 5, of: 20, answers: 9 }, ...extra });
  const ask = (classes: HeadClass[], extra: object = {}) => daysAttention({ classes, calendar, today, hour: 11, keepsRegisters: true, ...extra });
  it("says which registers are missing, from ten o'clock on a school day of the term", () => {
    const classes = [c("A"), c("B", { register: null }), c("Empty", { students: 0, register: null })];
    expect(ask(classes).map((a) => a.title)).toEqual(["SS1 B's register hasn't been taken today"]);
    expect(ask([c("A"), c("B", { register: null }), c("C", { register: null })])[0]).toMatchObject({ title: "2 registers haven't been taken today", why: "SS1 B and SS1 C." });
    expect(ask([c("A", { register: null })])[0]!.title).toBe("No register has been taken today");
    for (const quiet of [{ hour: 9 }, { today: "2026-10-04" }, { today: "2026-12-21" }, { calendar: null }, { keepsRegisters: false }]) expect(ask(classes, quiet)).toEqual([]);
  });
  it("says which classes haven't studied, once the term is a week old, and never one too small to say", () => {
    const quiet = c("Q", { usage: { studied: 0, of: 12, answers: 0 } });
    expect(ask([c("A"), quiet])).toMatchObject([{ id: "quiet", title: "Nobody in SS1 Q has studied here this week", to: "/students/learning?class=Q" }]);
    expect(ask([quiet, c("R", { usage: null })])).toHaveLength(1);
    expect(ask([quiet], { today: "2026-09-16" })).toEqual([]);
  });
});
