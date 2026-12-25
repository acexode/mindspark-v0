import { describe, expect, it } from "vitest";
import { igcseSyllabusSchema } from "@/lib/content/igcse-schema";
import { paperAnswerSchema } from "@/lib/content/paper-question-schema";
import { sampleQuestion } from "@/tests/helpers/igcse-questions";
import { answerLine, answerText } from "./answer-text";
import { coverage, homeSection, nextQuestion, sectionOfCode } from "./coverage";
import { nextStep } from "./next-step";
import { markQuestion } from "./score";
import { readIgcseState, recordPaper, recordQuestions, recordTotal } from "./state";
import { freshIgcseState } from "./types";

const line = (code: string) => ({ id: `igcse.mathematics.${code.toLowerCase().replace(".", "-")}`, code, title: `Line ${code}`, subtopicIds: ["sec.igcse-mathematics.a.b"], pastPaperCount: 0 });
const syllabus = igcseSyllabusSchema.parse({
  subjectId: "sec.igcse-mathematics",
  name: "Maths",
  source: { title: "x", url: "https://example.com" },
  sections: [{ id: "number", name: "Number", weight: 1, lines: [line("E1.1")] }, { id: "algebra", name: "Algebra and graphs", weight: 1, lines: [line("E2.5")] }, { id: "mensuration", name: "Mensuration", weight: 1, lines: [line("E5.2")] }],
});
const codes = sectionOfCode(syllabus);
const [q1, q2, q3] = [sampleQuestion("a.b", "w01"), sampleQuestion("a.b", "w02", { difficulty: 1 }), sampleQuestion("a.b", "w03", { difficulty: 3 })];
const all = [q1, q2, q3];
const papers = [{ id: "2", name: "Paper 2", calculator: false }, { id: "4", name: "Paper 4", calculator: true }];
const right = (q: typeof q1) => ({ [`${q.id}/a/0`]: "12", [`${q.id}/b/0`]: "20" });

describe("coverage", () => {
  const marks = markQuestion(q1, right(q1));
  const state = recordQuestions(freshIgcseState(), [q1], marks, {}, "practice", "2026-12-25");

  it("puts marks in the section each part tests, and a question where most of its marks are", () => {
    expect(homeSection(q1, codes)).toBe("algebra");
    const [number, algebra, mensuration] = coverage(syllabus, all, state);
    expect(number).toMatchObject({ questions: 0, outOf: 0 });
    expect(algebra).toMatchObject({ questions: 3, done: 1, got: 2, outOf: 3 });
    expect(mensuration).toMatchObject({ questions: 0, got: 3, outOf: 3 });
    expect(mensuration!.lines[0]).toMatchObject({ questions: 3, done: 1, got: 3, outOf: 3 });
  });
  it("changes the same record when only ticks change, and counts a new go", () => {
    const ticked = recordQuestions(state, [q1], marks, { [`${q1.id}/c`]: [0] }, "practice", "2026-12-26", true);
    expect(recordTotal(ticked.questions[q1.id]!)).toEqual({ got: 6, outOf: 6 });
    expect(ticked.questions[q1.id]).toMatchObject({ times: 1, on: "2026-12-25" });
    expect(recordQuestions(ticked, [q1], marks, {}, "paper", "2026-12-26").questions[q1.id]).toMatchObject({ times: 2, on: "2026-12-26" });
  });
  it("chooses new questions first, easy before hard, then the one that went worst", () => {
    expect(nextQuestion(all, freshIgcseState())).toBe(q2.id);
    expect(nextQuestion(all, freshIgcseState(), q2.id)).toBe(q1.id);
    let done = recordQuestions(state, [q2], markQuestion(q2, {}), {}, "practice", "2026-12-25");
    done = recordQuestions(done, [q3], markQuestion(q3, right(q3)), {}, "practice", "2026-12-24");
    expect(nextQuestion(all, done)).toBe(q2.id);
    expect(nextQuestion(all, done, q2.id)).toBe(q3.id);
    expect(nextQuestion([q1], done, q1.id)).toBe(q1.id);
  });
});

describe("the next thing to do", () => {
  const cover = (over: Array<Partial<{ done: number; got: number; outOf: number }>>) => coverage(syllabus, all, freshIgcseState()).map((s, i) => ({ ...s, questions: 3, ...over[i] }));
  const step = (sections: ReturnType<typeof cover>, state = freshIgcseState()) => nextStep({ papers, sections, state });

  it("starts with one question, then a paper once enough has been tried, then what is weakest", () => {
    expect(step(cover([]))).toMatchObject({ kind: "practise", sectionId: "number" });
    expect(step(cover([{ done: 1, got: 4, outOf: 4 }]))).toMatchObject({ kind: "practise", sectionId: "algebra" });
    expect(step(cover([{ done: 1 }, { done: 1, got: 2, outOf: 10 }]))).toMatchObject({ kind: "practise", sectionId: "algebra", reason: expect.stringContaining("2 of 10") });
    expect(step(cover([{ done: 1 }, { done: 1 }, { done: 1 }]))).toMatchObject({ kind: "paper", paperId: "2" });
    expect(step([])).toEqual({ kind: "nothing" });
  });
  it("finishes what was begun first", () => {
    const state = recordPaper(freshIgcseState(), { id: "p1", subjectId: "s", paperId: "4", submittedAt: "2026-12-25T10:00:00.000Z", secondsUsed: 60, marks: markQuestion(q1, {}), ticks: {}, finished: false }, [q1], codes);
    expect(step(cover([]), state)).toEqual({ kind: "finish-marking", paperId: "4", sessionId: "p1" });
    expect(nextStep({ papers, sections: cover([]), state, running: { sessionId: "p2", paperId: "2" } })).toEqual({ kind: "resume", paperId: "2", sessionId: "p2" });
    const same = recordPaper(state, { id: "p1", subjectId: "s", paperId: "4", submittedAt: "2026-12-25T10:00:00.000Z", secondsUsed: 60, marks: markQuestion(q1, {}), ticks: { [`${q1.id}/a`]: [0] }, finished: true }, [q1], codes);
    expect(same.papers).toHaveLength(1);
    expect(same.papers[0]!.tally).toEqual({ computer: 0, ticked: 1, outOf: 6, waiting: 0 });
  });
});

describe("a stored state", () => {
  it("drops what does not parse and keeps the rest", () => {
    const state = recordQuestions(freshIgcseState(), [q1], markQuestion(q1, {}), {}, "paper", "2026-12-25");
    expect(readIgcseState(JSON.parse(JSON.stringify(state)))).toEqual(state);
    expect(readIgcseState({ papers: [{ id: 3 }], questions: { x: { on: 1 } }, open: "no" })).toEqual({ startedAt: "1970-01-01T00:00:00.000Z", papers: [], questions: {} });
    expect(readIgcseState(null).papers).toEqual([]);
  });
});

describe("the right answer in words", () => {
  it.each([
    [{ kind: "number", value: "50*pi/3", accuracy: "3sf" }, "52.4"], [{ kind: "number", value: "12.0004", accuracy: "3sf" }, "12.0"], [{ kind: "number", value: "12465.9", accuracy: "3sf" }, "12500"], [{ kind: "number", value: "2*sqrt(5)" }, "2\\sqrt{5}"],
    [{ kind: "number", value: "0.00602345", accuracy: "3sf", form: "standard-form" }, "6.02 \\times 10^{-3}"], [{ kind: "numbers", values: ["3", "-1"], labels: ["x", "y"] }, "x = 3,\\; y = -1"], [{ kind: "inequality", value: "x>=3" }, "x \\geq 3"],
  ])("%j", (raw, latex) => expect(answerText(paperAnswerSchema.parse(raw))).toEqual({ latex }));
});

describe("an answer with what is printed round it", () => {
  it.each([
    [{ kind: "number", value: "99/4", before: "€" }, "€$24.75$"],
    [{ kind: "number", value: "3/8" }, "$\\frac{3}{8}$"],
    [{ kind: "number", value: "54.03", accuracy: "1dp", after: "°" }, "$54.0$°"],
    [{ kind: "number", value: "5", before: "x =", after: "cm" }, "$5$ cm"],
    [{ kind: "written", model: "Both sides are equal." }, "Both sides are equal."],
  ])("%j", (raw, line) => expect(answerLine(paperAnswerSchema.parse(raw))).toBe(line));
});
