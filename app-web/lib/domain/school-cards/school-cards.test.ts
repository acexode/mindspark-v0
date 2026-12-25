import { describe, expect, it } from "vitest";
import { classCards, FIVE_PARTS, manyNames, NAMES, oneCard } from "@/tests/helpers/report-card";
import type { ReportCard } from "@/lib/domain/school-results/types";
import { broadsheetOf, ROWS_A_PAGE, SUBJECTS_A_PAGE } from "./broadsheet";
import { allCards, cardTerms, keepCopies, withSchoolTerms } from "./kept";
import { columnsOf, fitOf, headLines, heightOf, moreFigures, ratingsOf, shrinkOf } from "./layout";
import { keptCardsSchema, reportCardSchema } from "./schema";
import { behindMarks, type TopicLesson } from "./topics";
import { gradeKey, inShort, isLow, markWords, ordinal, sinceLast } from "./words";

const withTotals = (totals: Record<string, number>): ReportCard => {
  const card = oneCard();
  return { ...card, subjects: Object.entries(totals).map(([name, total]) => ({ key: name.toLowerCase(), name, subjectId: `sec.${name.toLowerCase()}`, marks: {}, total, grade: "", remark: "" })) };
};
const ME = { kind: "student" } as const;
const ADA = { kind: "parent", name: "Ada" } as const;

describe("the words on a card", () => {
  it("counts places, and tells absent from not entered", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 103, 111].map(ordinal)).toEqual(["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "103rd", "111th"]);
    expect([0, 12.5, "absent", null, undefined].map((m) => markWords(m as never))).toEqual(["0", "12.5", "Abs", "–", "–"]);
  });
  it("gives each grade the marks it covers, whatever order they came in", () => {
    const bands = [{ grade: "F", min: 0, remark: "Fail" }, { grade: "A", min: 70, remark: "Excellent" }, { grade: "C", min: 50, remark: "Good" }];
    expect(gradeKey(bands).map((g) => `${g.grade} ${g.from}-${g.to}`)).toEqual(["A 70-100", "C 50-69", "F 0-49"]);
  });
  it("says what went well and what needs help, and never more than is true", () => {
    expect(inShort(withTotals({ Physics: 78, Biology: 74, Mathematics: 38 }), ADA)).toEqual(["Ada's highest mark was in Physics (78).", "Mathematics (38) needs more work."]);
    expect(inShort(withTotals({ Physics: 78, Biology: 78, Mathematics: 38, English: 41 }), ME)).toEqual(["Your highest mark was in Physics (78) and Biology (78).", "Mathematics (38) and English (41) need more work."]);
    expect(inShort(withTotals({ Physics: 60, Biology: 55 }), ME)[1]).toBe("No subject was marked low.");
    expect(inShort(withTotals({ Physics: 30, Biology: 20 }), ADA)).toEqual(["Ada's highest mark was in Physics (30).", "Every subject needs more work."]);
    expect(inShort(withTotals({ A: 70, B: 40, C: 41, D: 42, E: 43, F: 44 }), ME)[1]).toBe("B (40), C (41), D (42) and 2 more need more work.");
    expect(inShort(withTotals({ A: 70, B: 70, C: 70, D: 70 }), ME)[0]).toBe("Your highest mark was 70 out of 100, in every subject.");
    expect(inShort(withTotals({ Physics: 30 }), ME)).toEqual(["Your mark in Physics was 30 out of 100."]);
    expect(inShort(withTotals({}), ME)).toEqual(["There are no marks on this report sheet."]);
  });
  it("calls the school's own bottom grade low, even above half marks", () => {
    const bands = [{ grade: "Pass", min: 60, remark: "" }, { grade: "Fail", min: 0, remark: "" }];
    expect([isLow({ total: 55 }, { bands }), isLow({ total: 60 }, { bands }), isLow({ total: 49 }, { bands: [] })]).toEqual([true, false, true]);
  });
  it("compares only with the term just before, at the same school", () => {
    const now = { ...oneCard({ term: 1 }), average: 62.4 };
    const before = { ...oneCard({ term: 0 }), average: 58.1 };
    expect(sinceLast(now, before)).toBe("Up from 58.1 the term before");
    expect(sinceLast({ ...now, average: 58.1 }, before)).toBe("The same as the term before");
    expect(sinceLast(now, { ...before, year: "2025/2026" })).toBeNull();
    expect(sinceLast(now, { ...before, school: { ...before.school, name: "Crescent Academy" } })).toBeNull();
    expect(sinceLast(now, undefined)).toBeNull();
  });
});

describe("topics behind a low mark", () => {
  const lesson = (name: string, score: number, answers: number): TopicLesson => ({ id: name, name, score, answers, href: `/learn/${name}` });
  const card = withTotals({ Physics: 78, Mathematics: 38, Yoruba: 20, English: 45 });
  it("shows the weakest three with enough answers, for low subjects only", () => {
    const lessons = { "sec.mathematics": [lesson("Sets", 12, 6), lesson("Surds", 5, 2), lesson("Indices", 39, 3), lesson("Angles", 40, 9), lesson("Logs", 20, 4), lesson("Vectors", 30, 4)], "sec.physics": [lesson("Heat", 5, 9)], "sec.english": [lesson("Essay", 90, 20)] } as Record<string, TopicLesson[]>;
    const found = behindMarks(card, (id) => lessons[id] ?? []);
    expect(found.map((b) => [b.subject, b.topics.map((t) => t.name)])).toEqual([["Mathematics", ["Sets", "Logs", "Vectors"]]]);
  });
  it("says nothing when there is nothing to say", () => expect(behindMarks(card, () => [])).toEqual([]));
});

describe("fitting an A4 page", () => {
  it("has only the columns the card has", () => {
    expect(columnsOf(oneCard())).toMatchObject({ earlier: [], year: false, remark: true, position: false, comparisons: false, count: 7 });
    expect(columnsOf(oneCard({ term: 2, positions: true, comparisons: true, parts: FIVE_PARTS }))).toMatchObject({ earlier: [0, 1], year: true, remark: false, position: true, comparisons: true, count: 15 });
  });
  it("puts the terms before in the second term too, without the remark once the table is full", () => {
    expect(columnsOf(oneCard({ everything: true, term: 1, positions: true, comparisons: true }))).toMatchObject({ earlier: [0], year: true, remark: false });
    expect(columnsOf(oneCard({ everything: true, term: 1 }))).toMatchObject({ earlier: [0], year: true, remark: true });
  });
  it("lists ratings under their headings across the page, and a short list as before", () => {
    const { sections, across } = ratingsOf(oneCard({ everything: true }));
    expect([across, sections.map((s) => [s.name, s.ratings.length])]).toEqual([true, [["Behaviour", 13], ["Skills", 7]]]);
    expect(ratingsOf(oneCard())).toMatchObject({ across: false, sections: [{ name: null }] });
  });
  it("says under the school's name only what the school gave, and never the town twice", () => {
    expect(headLines({ name: "Unity College, Kano", town: "Kano", region: "Kano" })).toEqual({});
    expect(headLines({ name: "Unity College", town: "Kano", region: "Kano", address: "14 Palace Road", phone: "0803" })).toEqual({ place: "14 Palace Road, Kano", contact: "0803" });
  });
  it("counts the grades only for a school that gives one overall", () => {
    const card = oneCard({ everything: true, comparisons: true });
    expect(moreFigures(card).grades.reduce((n, g) => n + g.count, 0)).toBe(card.subjects.length);
    expect(moreFigures(card).range).toEqual([card.classLowest, card.classHighest]);
    expect(moreFigures(oneCard({ comparisons: true }))).toEqual({ grades: [], range: null });
  });
  it("sets a full card tighter than a short one", () => {
    expect(fitOf(oneCard({ subjects: 8 }))).toBe(0);
    const full = oneCard({ change: (c) => ({ ...c, teacherComment: { text: "x".repeat(500), by: "" }, headComment: { text: "x".repeat(400), by: "" } }) });
    expect(fitOf(full)).toBeGreaterThan(fitOf(oneCard({ subjects: 8 })));
    expect(heightOf(full, 3)).toBeLessThanOrEqual(297);
  });
});

describe("the broadsheet", () => {
  it("lists the class by name, with a gap for a subject not taken", () => {
    const cards = classCards(NAMES, { positions: true }).map((card, i) => ({ studentId: `s${i}`, card: i === 0 ? { ...card, subjects: card.subjects.slice(1) } : card }));
    const { pages, students } = broadsheetOf(cards);
    expect(students).toBe(22);
    expect(pages).toHaveLength(1);
    const [page] = pages;
    expect(page!.rows.map((r) => r.name)).toEqual([...NAMES].sort((a, b) => a.localeCompare(b)));
    expect(page!.rows.find((r) => r.id === "s0")!.marks.maths).toBeUndefined();
    const maths = page!.subjects.find((s) => s.key === "maths")!;
    const totals = cards.slice(1).map((c) => c.card.subjects[0]!.total);
    expect(maths).toMatchObject({ taking: 21, highest: Math.max(...totals), lowest: Math.min(...totals) });
  });
  it("cuts a big class into pages, each with names and headings, and figures on the last", () => {
    const cards = classCards(manyNames(61), {}).map((card, i) => ({ studentId: `s${i}`, card }));
    const { pages } = broadsheetOf(cards);
    expect(pages.map((p) => [p.rows.length, p.subjects.length, p.figures, p.totals])).toEqual([[ROWS_A_PAGE, 15, false, true], [ROWS_A_PAGE, 15, false, true], [1, 15, true, true]]);
    const wide = cards.map(({ studentId, card }) => ({ studentId, card: { ...card, subjects: [...card.subjects, ...card.subjects.map((s) => ({ ...s, key: `${s.key}2` }))] } }));
    expect(broadsheetOf(wide.slice(0, 5)).pages.map((p) => [p.subjects.length, p.totals])).toEqual([[SUBJECTS_A_PAGE, false], [14, true]]);
  });
  it("an empty class is one empty page", () => expect(broadsheetOf([])).toMatchObject({ students: 0, average: null, pages: [{ rows: [], subjects: [] }] }));
});

describe("cards that stay with the student", () => {
  const first = { schoolId: "a", sheetId: "s1", card: oneCard({ term: 0 }) };
  const second = { schoolId: "a", sheetId: "s2", card: oneCard({ term: 1 }) };
  it("reads the school's own card where there is one, newest first", () => {
    const kept = keepCopies([], [first], "2026-12-20T00:00:00.000Z");
    const corrected = { ...first, card: { ...first.card, average: 1 } };
    expect(allCards([second, corrected], kept).map((c) => [c.sheetId, c.card.average === 1])).toEqual([["s2", false], ["s1", true]]);
    expect(allCards([], [{ ...kept[0]!, broughtIn: true }])).toMatchObject([{ sheetId: "s1", broughtIn: true }]);
  });
  it("keeps one copy of each, the latest", () => {
    const once = keepCopies([], [first, second], "x");
    const twice = keepCopies(once, [{ ...first, card: { ...first.card, average: 2 } }], "y");
    expect(twice).toHaveLength(2);
    expect(twice.find((k) => k.sheetId === "s1")).toMatchObject({ card: { average: 2 }, keptAt: "y" });
  });
  it("stands for the term the student typed", () => {
    const typed = [{ id: "t", classLevel: "SS2", term: 1 as const, results: [{ name: "Physics", score: 99 }] }, { id: "u", classLevel: "SS1", term: 3 as const, results: [{ name: "Physics", score: 60 }] }];
    const terms = withSchoolTerms(typed, cardTerms(allCards([first], [])));
    expect(terms.map((t) => t.id)).toEqual(["s1", "u"]);
    expect(terms[0]).toMatchObject({ classLevel: "SS2", term: 1 });
  });
  it("passes its own check, and a forged one does not", () => {
    for (const card of [...classCards(NAMES, { term: 2, positions: true, comparisons: true }), ...classCards(NAMES, { term: 1, everything: true, comparisons: true })]) expect(reportCardSchema.parse(card)).toEqual(card);
    expect(keptCardsSchema.safeParse([{ ...first, keptAt: "x", card: { ...first.card, average: 400 } }]).success).toBe(false);
  });
});

describe("a sheet with too much on it", () => {
  it("is made smaller as a whole, and an ordinary one never is", () => {
    expect(shrinkOf(oneCard())).toBe(1);
    const card = oneCard({ parts: FIVE_PARTS, comparisons: true, positions: true, term: 2 });
    const full = { ...card, subjects: [...card.subjects, ...card.subjects.slice(0, 5)], teacherComment: { text: "word ".repeat(200), by: "A" } };
    expect(shrinkOf(full)).toBeLessThan(1);
    expect(shrinkOf(full)).toBeGreaterThanOrEqual(0.6);
  });
});
