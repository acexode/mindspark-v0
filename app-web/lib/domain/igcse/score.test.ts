import { describe, expect, it } from "vitest";
import { sampleQuestion } from "@/tests/helpers/igcse-questions";
import { partKey } from "./boxes";
import { boxKeys, cleanAnswers, cleanTicks, earned, markQuestion, outcome, sectionTallies, tallyOf } from "./score";

const question = sampleQuestion("a.b", "w01");
const [a, b, c] = question.parts.map((p) => partKey(question.id, p.label)) as [string, string, string];
const answers = (values: Record<string, string>) => Object.fromEntries(Object.entries(values).map(([k, v]) => [`${question.id}/${k}`, v]));

describe("marks for a question", () => {
  it("keeps the computer's marks and the student's ticks apart", () => {
    const marks = markQuestion(question, answers({ "a/0": "12", "b/0": "9" }));
    expect([marks[a]!.verdict, marks[b]!.verdict, marks[c]!.verdict]).toEqual(["right", "wrong", "own"]);
    const ticks = cleanTicks(question, marks, { [a]: [0], [b]: [0, 1, 2], [c]: [0], other: [0] });
    // Nothing to tick on a right answer, and never the answer's own mark on a wrong one.
    expect(ticks).toEqual({ [b]: [0, 1], [c]: [0] });
    expect(tallyOf([question], marks, ticks)).toEqual({ computer: 2, ticked: 3, outOf: 6, waiting: 0 });
  });

  it("takes only boxes on the paper, and nothing long", () => {
    expect(boxKeys(question)).toEqual([`${a}/0`, `${b}/0`]);
    expect(cleanAnswers([question], { [`${a}/0`]: "12", [`${b}/0`]: "  ", [`${c}/0`]: "x", nonsense: "1", [`${a}/1`]: 3 })).toEqual({ [`${a}/0`]: "12" });
    expect(cleanAnswers([question], { [`${a}/0`]: "1".repeat(500) })[`${a}/0`]).toHaveLength(120);
    expect(cleanAnswers([question], null)).toEqual({});
  });

  it("keeps what it cannot read waiting, not lost", () => {
    const marks = markQuestion(question, answers({ "a/0": "12,5" }));
    expect(tallyOf([question], marks, {})).toMatchObject({ computer: 0, waiting: 2 });
    expect(outcome(question, marks, {}, false)).toBeNull();
  });

  it("decides a question only when the ticks cannot change it", () => {
    const right = markQuestion(question, answers({ "a/0": "12", "b/0": "20" }));
    expect(outcome(question, right, {}, false)).toBe(true);
    const half = markQuestion(question, answers({ "a/0": "12" }));
    expect(outcome(question, half, {}, false)).toBeNull();
    expect(outcome(question, half, { [b]: [0, 1] }, false)).toBe(true);
    expect(outcome(question, half, {}, true)).toBe(false);
    const single = { id: "q", parts: [question.parts[0]!] };
    expect(outcome(single, markQuestion(single, { "q/a/0": "3" }), {}, false)).toBe(false);
  });

  it("adds up by syllabus section, in syllabus order, leaving out empty ones", () => {
    const marks = markQuestion(question, answers({ "a/0": "12" }));
    const rows = sectionTallies([question], marks, {}, new Map([["E1.1", "number"], ["E5.2", "mensuration"], ["E2.5", "algebra"]]));
    expect(rows.map((r) => [r.sectionId, earned(r), r.outOf])).toEqual([["mensuration", 0, 3], ["algebra", 2, 3]]);
  });
});
