import { describe, expect, it } from "vitest";
import { seededRng } from "@/lib/domain/utme/random";
import { analyseTest, leadWords, type TestAnalysis, type Sitting, type TestQuestion } from "./analysis";
import { pickQuestions, swapQuestion, type PoolQuestion } from "./build";
import { newClassCode, readClassCode, showClassCode } from "./code";
import { noticeOf, type TestCard } from "./notice";
import { overviewOf } from "./overview";
import { keepsOptionOrder, markPaper, paperFor, readAnswers, scoreOf, showAnswers } from "./paper";
import { acceptsAnswers, closeChoices, deadlineFor, fromLagosField, GRACE_MS, scheduleProblem, testState, toLagosField, whenWords } from "./schedule";
import { textProblem, tidy } from "./words";

const NOW = Date.parse("2026-12-22T09:00:00.000Z");
const iso = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString();

describe("class codes", () => {
  it("uses only characters that can't be misread or misheard", () => {
    const rng = seededRng("codes");
    for (let i = 0; i < 300; i += 1) {
      const code = newClassCode((n) => Math.floor(rng() * n));
      expect(code).toMatch(/^[CFHKMRWXY234679]{6}$/);
      expect(readClassCode(code)).toBe(code);
      expect(code).not.toMatch(/(.)\1/); // never "double C"
    }
  });
  it("reads a code however it was typed, and refuses what can't be one", () => {
    expect(readClassCode(" khm-4r7 ")).toBe("KHM4R7");
    expect(readClassCode("KHM 4R")).toBeNull();
    expect(readClassCode("KHMOR7")).toBeNull();
    expect(showClassCode("KHM4R7")).toBe("KHM 4R7");
  });
});

describe("words other people see", () => {
  it("takes ordinary names and titles", () => {
    for (const ok of ["SS2 Gold", "Mid-term test 2 (2026/2027)", "Mrs. Adéṣọlá O'Connor-Bello", "Week 5: Motion"]) expect(textProblem(ok, "It", 60)).toBeNull();
  });
  it("refuses links, numbers to call and handles", () => {
    for (const bad of ["see www.site.ng", "https://x.y", "0803 123 4567", "+234 803-123-4567", "follow @me", "a@b.co", "bit.ly/abc"]) expect(textProblem(bad, "It", 60), bad).toContain("can't hold");
  });
  it("tidies hidden characters and caps length", () => {
    expect(tidy("  SS2\u202e \n Gold ")).toBe("SS2 Gold");
    expect(textProblem("x".repeat(61), "The title", 60)).toContain("60 characters");
    expect(tidy(undefined)).toBe("");
  });
});

describe("when a test runs", () => {
  const test = { status: "set" as const, opensAt: iso(0), closesAt: iso(60), minutes: 40 };
  it("moves through its states, holding results back for the grace", () => {
    expect(testState({ ...test, status: "draft" }, NOW)).toBe("draft");
    expect(testState(test, NOW - 1)).toBe("scheduled");
    expect(testState(test, NOW)).toBe("open");
    expect(testState(test, NOW + 60 * 60_000)).toBe("closing");
    expect(testState(test, NOW + 60 * 60_000 + GRACE_MS)).toBe("closed");
  });
  it("gives the full time, or what is left before closing", () => {
    expect(deadlineFor(test, NOW)).toBe(iso(40));
    expect(deadlineFor(test, NOW + 50 * 60_000)).toBe(iso(60));
  });
  it("takes answers up to the grace, and not at all after handing in or once closed early", () => {
    const attempt = { deadline: iso(40), profileId: "ada" };
    expect(acceptsAnswers(attempt, test, NOW + 40 * 60_000 + GRACE_MS)).toBe(true);
    expect(acceptsAnswers(attempt, test, NOW + 40 * 60_000 + GRACE_MS + 1)).toBe(false);
    expect(acceptsAnswers({ ...attempt, submittedAt: iso(5) }, test, NOW + 6 * 60_000)).toBe(false);
    expect(acceptsAnswers(attempt, { closesAt: iso(10) }, NOW + 11 * 60_000)).toBe(false);
  });
  it("explains a schedule that can't work", () => {
    expect(scheduleProblem({ minutes: 40, opensAt: NOW, closesAt: NOW + 60 * 60_000 }, NOW)).toBeNull();
    expect(scheduleProblem({ minutes: 40, opensAt: NOW, closesAt: NOW + 30 * 60_000 }, NOW)).toContain("all 40 minutes");
    expect(scheduleProblem({ minutes: 40, opensAt: NOW + 5e6, closesAt: NOW + 1e6 }, NOW)).toContain("after the test opens");
    expect(scheduleProblem({ minutes: 2, opensAt: NOW, closesAt: NOW + 1e7 }, NOW)).toContain("time limit");
    expect(scheduleProblem({ minutes: 40, opensAt: NOW, closesAt: Number.NaN }, NOW)).toContain("Choose when");
  });
  it("offers only closing times that leave room for the whole test", () => {
    const evening = Date.parse("2026-12-22T18:30:00.000Z"); // 7:30 pm in Lagos
    expect(closeChoices(evening, 40).map((c) => c.label)).toEqual(["An hour after it opens", "8 pm the next day", "A week later"]);
    expect(closeChoices(NOW, 90).map((c) => c.label)).toEqual(["8 pm that day", "8 pm the next day", "A week later"]);
    expect(toLagosField(closeChoices(NOW, 40)[1]!.at)).toBe("2026-12-22T20:00");
  });
  it("speaks and reads Nigerian time", () => {
    expect(toLagosField(NOW)).toBe("2026-12-22T10:00");
    expect(fromLagosField("2026-12-22T10:00")).toBe(NOW);
    expect(fromLagosField("nonsense")).toBeNaN();
    expect(whenWords(iso(0), NOW)).toBe("10:00 today");
    expect(whenWords(iso(24 * 60), NOW)).toBe("10:00 tomorrow");
    expect(whenWords(iso(48 * 60), NOW)).toBe("10:00 on Thu 24 Dec");
  });
});

const pool: PoolQuestion[] = ["a", "b", "c"].flatMap((s) => Array.from({ length: 12 }, (_, i) => ({ id: `${s}${i}`, subtopicId: s, difficulty: (i % 3) + 1, stem: `Question ${i} on ${s}` })));

describe("choosing questions", () => {
  const pick = (over: Partial<Parameters<typeof pickQuestions>[0]> = {}) => pickQuestions({ pool, subtopicIds: ["a", "b", "c"], count: 12, seen: new Set(), rng: seededRng("t"), ...over });
  it("spreads evenly, in course order, with a mix of difficulty and nothing twice", () => {
    const ids = pick();
    expect(new Set(ids).size).toBe(12);
    expect(ids.map((id) => id[0]).join("")).toBe("aaaabbbbcccc");
    const hard = ids.filter((id) => pool.find((q) => q.id === id)!.difficulty === 3).length;
    expect(hard).toBeGreaterThan(0);
    expect(hard).toBeLessThanOrEqual(4);
  });
  it("avoids what the class has seen until there is nothing else, and never repeats a stem", () => {
    const seen = new Set(pool.filter((q) => q.subtopicId === "a" && !["a1", "a2"].includes(q.id)).map((q) => q.id));
    expect(pick({ subtopicIds: ["a"], count: 2, seen }).sort()).toEqual(["a1", "a2"]);
    expect(pick({ subtopicIds: ["a"], count: 5, seen })).toHaveLength(5);
    const twins = [{ ...pool[0]!, id: "x1", stem: "What is 2 + 2?" }, { ...pool[0]!, id: "x2", stem: "what is 2+2" }];
    expect(pick({ pool: twins, subtopicIds: ["a"], count: 2 })).toHaveLength(1);
  });
  it("swaps within the subtopic, never bringing one back", () => {
    let questionIds = ["a0", "b0"];
    const replaced: string[] = [];
    for (let i = 0; i < 11; i += 1) {
      const old = questionIds[0]!;
      const next = swapQuestion({ pool, questionIds, replaced, id: old, seen: new Set(), rng: seededRng(String(i)) });
      expect(next).toMatch(/^a/);
      expect([...questionIds, ...replaced]).not.toContain(next);
      replaced.push(old);
      questionIds = [next!, "b0"];
    }
    expect(swapQuestion({ pool, questionIds, replaced, id: questionIds[0]!, seen: new Set(), rng: seededRng("z") })).toBeNull();
    expect(swapQuestion({ pool, questionIds, replaced, id: "c0", seen: new Set(), rng: seededRng("z") })).toBeNull();
  });
});

describe("one student's paper", () => {
  const options = ["o1", "o2", "o3", "o4"].map((id) => ({ id, text: `text ${id}` }));
  const questions = Array.from({ length: 10 }, (_, i) => ({ id: `Q${i}`, options, explanation: "Because." }));
  const key = new Map(questions.map((q) => [q.id, "o2"]));
  it("is the same questions in another order, and the same each time it is asked for", () => {
    const one = paperFor(questions, "t:ada");
    const two = paperFor(questions, "t:bayo");
    expect(paperFor(questions, "t:ada")).toEqual(one);
    expect(one).not.toEqual(two);
    expect(one.map((p) => p.questionId).sort()).toEqual(two.map((p) => p.questionId).sort());
  });
  it("keeps the order of options that only make sense where they were written", () => {
    const q = (text: string, explanation = "") => ({ id: "q", options: [{ id: "a", text }], explanation });
    for (const t of ["All of the above", "None of the above", "Both A and B", "A, B", "None of these", "options A"]) expect(keepsOptionOrder(q(t)), t).toBe(true);
    for (const t of ["A force", "Vitamin C", "12 cm above ground level?".replace("above", "over"), "A and an arc"]) expect(keepsOptionOrder(q(t)), t).toBe(false);
    expect(keepsOptionOrder(q("x", "Option B is wrong because…"))).toBe(true);
    expect(keepsOptionOrder(q("x", "The answer a student gives…"))).toBe(false);
  });
  it("turns places into real ids and back, dropping anything not on the paper", () => {
    const paper = paperFor(questions, "t:ada");
    const read = readAnswers(paper, { q1: "b", q2: "z", q99: "a", Q3: "o2", __proto__: "a" }, ["q2", "nope", 4]);
    expect(read).toEqual({ answers: { [paper[0]!.questionId]: paper[0]!.options[1] }, flagged: [paper[1]!.questionId] });
    expect(showAnswers({ paper, ...read })).toEqual({ answers: { q1: "b" }, flagged: ["q2"] });
    expect(readAnswers(paper, null, "x")).toEqual({ answers: {}, flagged: [] });
  });
  it("gives one mark a right answer, nothing off for a wrong one, and ignores a question that is gone", () => {
    const paper = paperFor(questions, "t:ada");
    const marks = markPaper({ paper, answers: { Q0: "o2", Q1: "o1", Q9: "o2" } }, new Map([...key].filter(([id]) => id !== "Q9")));
    expect(scoreOf(marks)).toEqual({ right: 1, total: 9, percent: 11 });
  });
});

const QUESTIONS: TestQuestion[] = Array.from({ length: 10 }, (_, i) => ({ id: `q${i}`, number: i + 1, subtopicId: i < 5 ? "motion" : "forces", misconceptions: i === 9 ? { b: "mc.weight-is-mass" } : undefined }));
const nameOf = (id: string) => (id === "motion" ? "Motion" : "Forces");

/** `right` lists right answers; everything else chose "b" unless blank. */
function sat(name: string, right: number[], blank: number[] = []): Sitting {
  const ids = QUESTIONS.map((q) => q.id);
  return {
    memberId: `m-${name}`,
    name,
    attempt: {
      marks: Object.fromEntries(ids.map((id, i) => [id, right.includes(i)])),
      answers: Object.fromEntries(ids.flatMap((id, i) => (blank.includes(i) ? [] : [[id, right.includes(i) ? "a" : "b"]]))),
      startedAt: iso(0),
      submittedAt: iso(20),
    },
  };
}
const upTo = (n: number) => Array.from({ length: n }, (_, i) => i);

describe("what a test shows the teacher", () => {
  const result = analyseTest([sat("Chidi", upTo(9)), sat("Ada", upTo(8)), sat("Bola", upTo(7)), sat("Musa", upTo(3)), sat("Ngozi", upTo(6), [6, 7, 8, 9]), { memberId: "m-Tunde", name: "Tunde" }], QUESTIONS, nameOf);
  it("has the class's figures", () => {
    expect(result).toMatchObject({ average: 66, middle: 70, highest: 90, lowest: 30, bands: [1, 0, 0, 1, 3], wholeClass: false });
    expect(result.absent).toEqual([{ memberId: "m-Tunde", name: "Tunde" }]);
    expect(result.students.map((s) => s.name)).toEqual(["Ada", "Bola", "Chidi", "Musa", "Ngozi"]);
    expect(result.students[0]).toMatchObject({ right: 8, total: 10, minutes: 20 });
  });
  it("finds the most missed questions, the wrong option chosen and the idea behind it", () => {
    expect(result.missed[0]).toMatchObject({ number: 10, right: 0, taken: 5, percent: 0, blank: 1, topWrong: { optionId: "b", count: 4, misconceptionId: "mc.weight-is-mass" } });
    expect(result.missed.every((q) => q.percent < 60)).toBe(true);
  });
  it("says what to teach again", () => {
    expect(result.reteach).toEqual([expect.objectContaining({ subtopicId: "forces", percent: 40 })]);
  });
  it("names who needs help with a reason, lowest first", () => {
    expect(result.help).toEqual([
      { memberId: "m-Musa", name: "Musa", percent: 30, reason: "3 of 10 right. Lost most on Forces (0 of 5)." },
      { memberId: "m-Ngozi", name: "Ngozi", percent: 60, reason: "6 of 10 right. Left 4 blank, so time or confidence may be the problem." },
    ]);
  });
  it("turns to the class when most of it is low, and survives an empty test", () => {
    expect(analyseTest([sat("A", upTo(2)), sat("B", upTo(3)), sat("C", upTo(8))], QUESTIONS, nameOf).wholeClass).toBe(true);
    expect(analyseTest([], QUESTIONS, nameOf)).toMatchObject({ students: [], average: 0, highest: 0, lowest: 0, topics: [], help: [], missed: [], wholeClass: false });
  });
});

describe("a class across its tests", () => {
  const test = (id: string, day: number, marks: Record<string, number>) => ({ id, title: id, closesAt: iso(day * 1440), analysis: analyseTest(Object.entries(marks).map(([n, right]) => sat(n, upTo(right))), QUESTIONS, nameOf) });
  const members = ["Ada", "Bola", "Chidi", "Dayo"].map((name) => ({ id: `m-${name}`, name, joinedAt: name === "Dayo" ? iso(1.5 * 1440) : iso(0) }));
  const view = overviewOf([test("t3", 3, { Ada: 9, Bola: 3 }), test("t1", 1, { Ada: 9, Bola: 3, Chidi: 8 }), test("t2", 2, { Ada: 9, Bola: 5 })], members);
  it("puts tests in order and marks who was away and who had not joined", () => {
    expect(view.tests.map((t) => t.id)).toEqual(["t1", "t2", "t3"]);
    expect(view.rows.map((r) => r.cells)).toEqual([[90, 90, 90], [30, 50, 30], [80, "absent", "absent"], ["before", "absent", "absent"]]);
    expect(view.rows.map((r) => r.average)).toEqual([90, 37, 80, null]);
  });
  it("notes only what has lasted", () => {
    expect(view.rows.map((r) => r.note)).toEqual([null, "Below 40% in 2 of the last 3 tests taken.", "Missed the last two tests.", "Missed the last two tests."]);
  });
  it("finds the topics that stay weak", () => {
    expect(view.weakTopics.map((t) => t.subtopicId)).toEqual(["forces"]);
  });
});

describe("the sentence at the top of the results", () => {
  const base = { students: [{}], working: [], reteach: [], shaky: [], wholeClass: false, average: 72 } as unknown as TestAnalysis;
  const say = (over: object) => leadWords({ ...base, ...over } as TestAnalysis, (id) => id.toUpperCase());
  it("says what to do next, and never blames one student for a whole class's topic", () => {
    expect(say({ students: [] })).toContain("Nobody took");
    expect(say({})).toBe("The class has this well. You can move on.");
    expect(say({ average: 55, reteach: [{ subtopicId: "surds" }] })).toBe("Most of the class is getting there. Teach SURDS again before moving on.");
    expect(say({ average: 30, wholeClass: true, reteach: [{ subtopicId: "surds" }] })).toContain("rather than any one student");
  });
});

describe("Home's one line about a class test", () => {
  const card = (id: string, over: Partial<TestCard>): TestCard => ({ id, classId: "c", title: id, subject: "Mathematics", questions: 5, minutes: 10, opensAt: iso(-60), closesAt: iso(60), resultsAt: iso(61), state: "open", mine: "not-started", moreTimeUntil: null, ranOut: false, score: null, ...over });
  const pick = (...tests: TestCard[]) => noticeOf([{ tests }], NOW)?.id ?? null;
  const marked = card("marked", { state: "closed", mine: "handed-in", closesAt: iso(-60), score: { right: 3, total: 5, percent: 60 } });
  it("puts a running test first, then the open one that closes soonest, then a new result, then one coming", () => {
    const soon = card("soon", { closesAt: iso(20) });
    const coming = card("coming", { state: "scheduled", opensAt: iso(120), closesAt: iso(180) });
    expect(pick(coming, marked, card("later", {}), soon, card("running", { mine: "working" }))).toBe("running");
    expect(pick(coming, marked, card("later", {}), soon)).toBe("soon");
    expect(pick(coming, marked)).toBe("marked");
    expect(pick(coming)).toBe("coming");
  });
  it("says nothing about a test handed in, missed, long past or far off", () => {
    expect(pick(card("in", { mine: "handed-in" }), card("missed", { state: "closed", mine: "missed" }), { ...marked, closesAt: iso(-5 * 24 * 60) }, card("far", { state: "scheduled", opensAt: iso(3 * 24 * 60) }))).toBeNull();
  });
});
