import { describe, expect, it } from "vitest";
import { ENOUGH_QUESTIONS, fitToClass, isTaught, lessonsUpTo } from "./misconception-class";
import { getContentIndex, getMisconception, getQuestions } from "./loader";

const count = (id: string) => (subs: string[]) =>
  subs.flatMap((s) => getQuestions(s)).filter((q) => Object.values(q.optionMisconceptions ?? {}).includes(id)).length;
const fit = (id: string, studentClass: string) => fitToClass(getMisconception(id)!, studentClass, count(id));
const TERMS = "sec.mathematics.mc.sign-not-changed-when-moving-terms";
const isJunior = (id: string) => id.includes(".jss-");

describe("fitToClass", () => {
  it("keeps a junior student on junior questions and lessons", () => {
    const m = fit(TERMS, "JSS2");
    expect(m.subtopicIds.length).toBeGreaterThan(0);
    expect([...m.subtopicIds, ...m.remedy.lessonIds].every(isJunior)).toBe(true);
  });

  it("keeps a senior student on senior work when there is enough of it", () => {
    const m = fit(TERMS, "SS2");
    expect(count(TERMS)(m.subtopicIds)).toBeGreaterThanOrEqual(ENOUGH_QUESTIONS);
    expect([...m.subtopicIds, ...m.remedy.lessonIds].some(isJunior)).toBe(false);
  });

  it("fills in with earlier work, after the student's own, when their own is short", () => {
    const subs = fit("sec.mathematics.mc.square-of-sum-as-sum-of-squares", "SS2").subtopicIds;
    expect(isJunior(subs[0]!)).toBe(false);
    expect(subs.some(isJunior)).toBe(true);
  });

  it("never offers any class a question or lesson it has not been taught, for a mistake it can meet", () => {
    const wrong: string[] = [];
    for (const m of getContentIndex().misconceptionById.values()) {
      for (const c of ["JSS1", "JSS2", "JSS3", "SS1", "SS2", "SS3"]) {
        if (!m.id.startsWith("sec.") || !m.subtopicIds.some((s) => isTaught(s, c))) continue;
        const f = fitToClass(m, c, count(m.id));
        for (const id of [...f.subtopicIds, ...f.remedy.lessonIds.map((l) => l.replace(/\.lesson$/, ""))]) if (!isTaught(id, c)) wrong.push(`${c} ${m.id} ${id}`);
      }
    }
    expect(wrong).toEqual([]);
  });
});

describe("lessonsUpTo", () => {
  it("does not send junior work to a senior lesson", () => {
    const own = "sec.mathematics.jss-algebra.simple-equations";
    expect(lessonsUpTo(getMisconception(TERMS)!, own)).toEqual([`${own}.lesson`]);
  });
});
