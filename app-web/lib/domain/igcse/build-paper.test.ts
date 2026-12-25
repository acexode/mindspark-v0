import { describe, expect, it } from "vitest";
import { buildPaper, minutesFor, type PoolQuestion } from "./build-paper";

const weights = { number: 20, algebra: 26, coordinates: 8, geometry: 10, mensuration: 8, trigonometry: 9, transformations: 6, probability: 6, statistics: 7 };
const sections = Object.keys(weights);
const LENGTHS = [2, 3, 5, 8];

/** Eight lessons a section, three questions a lesson, as the content will have. */
function pool(lessons = 8): PoolQuestion[] {
  return sections.flatMap((section, s) =>
    Array.from({ length: lessons * 3 }, (_, i) => {
      const marks = i % 3 === 0 ? 2 + (i % 2) : i % 3 === 1 ? 4 + (i % 2) : 6 + ((i + s) % 4);
      return { id: `${section}-${i}`, subtopicId: `${section}.${Math.floor(i / 3)}`, marks, difficulty: ((i % 3) + 1) as 1 | 2 | 3, calculator: (["no", "yes", "either"] as const)[(i + Math.floor(i / 3)) % 3]!, sections: { [section]: marks } };
    }),
  );
}
const shape = (calculator: boolean) => ({ calculator, marks: 100, weights });
const byId = (all: PoolQuestion[]) => new Map(all.map((q) => [q.id, q]));

describe("building a paper", () => {
  const all = pool();
  const known = byId(all);
  const seeds = Array.from({ length: 25 }, (_, i) => `seed-${i}`);

  it("comes to 100 marks within 2, allows only the right questions and never repeats one", () => {
    for (const seed of seeds) {
      for (const calculator of [false, true]) {
        const paper = buildPaper(shape(calculator), all, seed);
        const questions = paper.questionIds.map((id) => known.get(id)!);
        expect(Math.abs(paper.marks - 100)).toBeLessThanOrEqual(2);
        expect(questions.reduce((n, q) => n + q.marks, 0)).toBe(paper.marks);
        expect(paper.short).toBe(false);
        expect(questions.some((q) => q.calculator === (calculator ? "no" : "yes"))).toBe(false);
        expect(new Set(paper.questionIds).size).toBe(paper.questionIds.length);
      }
    }
  });

  it("touches every section, with algebra and number heaviest", () => {
    for (const seed of seeds) {
      const got = Object.fromEntries(sections.map((s) => [s, 0]));
      for (const id of buildPaper(shape(false), all, seed).questionIds) for (const [s, m] of Object.entries(known.get(id)!.sections)) got[s]! += m;
      expect(Math.min(...Object.values(got))).toBeGreaterThan(0);
      for (const s of sections) expect(Math.abs(got[s]! - weights[s as keyof typeof weights])).toBeLessThanOrEqual(5);
      expect(Object.entries(got).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([s]) => s).sort()).toEqual(["algebra", "number"]);
    }
  });

  it("starts with short questions and ends with long ones", () => {
    for (const seed of seeds) {
      const marks = buildPaper(shape(true), all, seed).questionIds.map((id) => known.get(id)!.marks);
      const third = Math.floor(marks.length / 3);
      const mean = (m: number[]) => m.reduce((a, b) => a + b, 0) / m.length;
      expect(mean(marks.slice(0, third))).toBeLessThan(mean(marks.slice(third, -third)));
      expect(mean(marks.slice(third, -third))).toBeLessThan(mean(marks.slice(-third)));
    }
  });

  it("is the same for the same seed and different for another", () => {
    expect(buildPaper(shape(false), all, "a")).toEqual(buildPaper(shape(false), all, "a"));
    expect(buildPaper(shape(false), all, "a").questionIds).not.toEqual(buildPaper(shape(false), all, "b").questionIds);
  });

  it("asks nothing from the last papers while other questions remain", () => {
    const first = buildPaper(shape(false), all, "one");
    const second = buildPaper(shape(false), all, "two", first.questionIds);
    expect(second.questionIds.filter((id) => first.questionIds.includes(id))).toEqual([]);
    expect(second.short).toBe(false);
  });

  it("brings the oldest back first when it has to", () => {
    const few = pool(2);
    const usable = few.filter((q) => q.calculator !== "yes");
    const [oldest, newest] = [usable.slice(0, 5).map((q) => q.id), usable.slice(5).map((q) => q.id)];
    const paper = buildPaper(shape(false), few, "s", [...newest, ...oldest]);
    for (const id of oldest) expect(paper.questionIds).toContain(id);
  });

  it("gives a shorter paper from a thin pool, says so, and keeps the pace", () => {
    const thin = LENGTHS.map((marks, i): PoolQuestion => ({ id: `t${i}`, subtopicId: `t.${i}`, marks, difficulty: 2, calculator: "either", sections: { algebra: marks } }));
    const paper = buildPaper(shape(false), thin, "s");
    expect(paper).toMatchObject({ marks: 18, short: true });
    expect(paper.questionIds).toHaveLength(4);
    expect(minutesFor(18, { marks: 100, minutes: 120 })).toBe(22);
    expect(minutesFor(99, { marks: 100, minutes: 120 })).toBe(120);
    expect(buildPaper(shape(false), [], "s")).toEqual({ questionIds: [], marks: 0, short: true });
  });
});
