import { describe, expect, it, vi } from "vitest";
import { toPublicAnswer } from "@/lib/content/paper-question-schema";
import { answerText } from "@/lib/domain/igcse/answer-text";
import { allowedOn, buildPaper } from "@/lib/domain/igcse/build-paper";
import { keyIsMarkedRight, markAnswer } from "@/lib/domain/igcse/marking";
import { readBox } from "@/lib/domain/igcse/typed";

vi.mock("server-only", () => ({}));
const { courseFor, lessonFor, poolOf, questionsById } = await import("./bank");

/** The papers and the marker against the questions students really meet. */
const course = courseFor()!;
const pool = poolOf(course);
const byId = new Map(pool.map((q) => [q.id, q]));
const weights = Object.fromEntries(course.syllabus.sections.map((s) => [s.id, s.weight]));
const parts = course.questions.flatMap((q) => q.parts.map((part) => ({ id: `${q.id} (${part.label})`, answer: part.answer })));

describe("papers built from the real questions", () => {
  it.each(course.subject.papers)("$name reaches its full marks for many seeds, with only the questions it allows", (paper) => {
    for (let seed = 0; seed < 25; seed++) {
      const built = buildPaper({ calculator: paper.calculator, marks: paper.marks, weights }, pool, `seed-${seed}`, []);
      expect(built, `seed ${seed}`).toMatchObject({ marks: paper.marks, short: false });
      expect(new Set(built.questionIds).size).toBe(built.questionIds.length);
      const chosen = built.questionIds.map((id) => byId.get(id)!);
      expect(chosen.every((q) => allowedOn(q, paper.calculator))).toBe(true);
      expect(new Set(chosen.flatMap((q) => Object.keys(q.sections))).size).toBe(course.syllabus.sections.length);
    }
  });

  it.each(course.subject.papers)("a second $name shares few questions with the one before", (paper) => {
    const shape = { calculator: paper.calculator, marks: paper.marks, weights };
    const first = buildPaper(shape, pool, "one", []);
    const second = buildPaper(shape, pool, "two", first.questionIds);
    const again = second.questionIds.filter((id) => first.questionIds.includes(id));
    expect(second.marks).toBe(paper.marks);
    expect(again).toEqual([]);
  });

  it("every question belongs to a section and has a lesson", () => {
    expect(pool.filter((q) => Object.keys(q.sections).length === 0)).toEqual([]);
    expect(questionsById(pool.map((q) => q.id)).filter((q) => !lessonFor(q))).toEqual([]);
  });
});

describe("the marker on every stored answer", () => {
  it("marks each one right", () => expect(parts.filter((p) => !keyIsMarkedRight(p.answer)).map((p) => p.id)).toEqual([]));

  it("reads an unlabelled list in any order", () => {
    const lists = parts.flatMap(({ id, answer }) => (answer.kind === "numbers" && !answer.labels && answer.accuracy === "exact" ? [{ id, answer }] : []));
    expect(lists.length).toBeGreaterThan(0);
    for (const { id, answer } of lists) expect(markAnswer(answer, [...answer.values].reverse()).verdict, id).toBe("right");
  });

  it("reads x² and x^2 alike", () => {
    const powers = parts.flatMap(({ id, answer }) => (answer.kind === "expression" && /\^[23](?!\d)/.test(answer.value) ? [{ id, answer }] : []));
    expect(powers.length).toBeGreaterThan(0);
    for (const { id, answer } of powers) expect(markAnswer(answer, [answer.value.replace(/\^2(?!\d)/g, "²").replace(/\^3(?!\d)/g, "³")]).verdict, id).toBe("right");
  });

  it("reads every inequality as the screen does, whatever its letter", () => {
    const keys = parts.flatMap(({ id, answer }) => (answer.kind === "inequality" ? [{ id, answer }] : []));
    expect(keys.length).toBeGreaterThan(0);
    for (const { id, answer } of keys) expect(readBox(toPublicAnswer(answer), answer.value), id).toMatchObject({ ok: true });
  });

  it("never shows the stored form: every answer is drawn as maths", () => {
    const raw = parts.filter(({ answer }) => {
      const shown = answerText(answer);
      return "latex" in shown && /\*|sqrt\(|\bpi\b(?<!\\pi)|<=|>=/.test(shown.latex);
    });
    expect(raw.map((p) => [p.id, answerText(p.answer)])).toEqual([]);
  });
});
