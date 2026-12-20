import { describe, expect, it } from "vitest";
import type { ContentIndex } from "./loader";
import { misconceptionFileSchema, type Misconception } from "./misconception-schema";
import { validateMisconceptions } from "./misconception-validate";
import { questionSchema, subjectSchema, toPublicQuestion, type Question } from "./schema";

const provenance = { sources: [{ id: "t", title: "Test", type: "authored" as const }], reviewStatus: "draft" as const, verified: false };
const ST = "sec.maths-test.algebra.expansion";
const MC = "sec.maths-test.mc.square-each-term";

const subject = subjectSchema.parse({
  id: "sec.maths-test",
  level: "secondary",
  name: "Maths test",
  shortName: "MT",
  description: "A small subject used only by this test file.",
  curricula: ["WAEC"],
  classLevels: ["SS1"],
  accentColor: "#123456",
  icon: "calculator",
  provenance,
  topics: [
    {
      id: "sec.maths-test.algebra",
      name: "Algebra",
      order: 1,
      summary: "Algebra for the test subject.",
      classLevels: ["SS1"],
      subtopics: [{ id: ST, name: "Expansion", order: 1, summary: "Expanding brackets.", objectives: [{ id: `${ST}.o1`, text: "Expand a squared bracket." }] }],
    },
  ],
});

function question(extra: Partial<Question> = {}): Question {
  return questionSchema.parse({
    id: `${ST}.q001`,
    subtopicId: ST,
    objectiveIds: [`${ST}.o1`],
    type: "mcq",
    difficulty: 1,
    stem: "Expand $(x+3)^2$.",
    options: [
      { id: "a", text: "$x^2+6x+9$" },
      { id: "b", text: "$x^2+9$" },
      { id: "c", text: "$x^2+3x+9$" },
    ],
    correctOptionId: "a",
    explanation: "Multiply the bracket by itself: $x^2 + 3x + 3x + 9$.",
    distractorRationale: { b: "Squared each term", c: "Only one middle term" },
    optionMisconceptions: { b: MC },
    examMeta: { board: "WAEC", style: "exam-pattern" },
    provenance,
    ...extra,
  });
}

function misconception(extra: Partial<Misconception> = {}): Misconception {
  return {
    id: MC,
    name: "Squaring each term",
    description: "Treats $(a+b)^2$ as $a^2+b^2$.",
    studentWording: "You sometimes square each term in a bracket on its own.",
    subtopicIds: [ST],
    remedy: { lessonIds: [], probeQuestionIds: [`${ST}.q001`] },
    ...extra,
  };
}

function issuesFor(q: Question, m: Misconception = misconception()) {
  const index = {
    subjects: [subject],
    subtopicById: new Map([[ST, { subtopic: subject.topics[0]!.subtopics[0]!, topic: subject.topics[0]!, subject }]]),
    lessonBySubtopicId: new Map(),
    questionById: new Map([[q.id, q]]),
    questionsBySubtopicId: new Map([[ST, [q]]]),
    misconceptionById: new Map([[m.id, m]]),
    misconceptionsBySubjectId: new Map([[subject.id, [m]]]),
  } satisfies Partial<ContentIndex>;
  return validateMisconceptions(index).map((issue) => issue.message);
}

describe("misconception validation", () => {
  it("accepts a mapped wrong option and a matching probe", () => {
    expect(issuesFor(question())).toEqual([]);
  });

  it("rejects a mapping on the correct option", () => {
    expect(issuesFor(question({ optionMisconceptions: { a: MC } })).join()).toMatch(/correct option "a"/);
  });

  it("rejects a mapping to an option that does not exist", () => {
    expect(issuesFor(question({ optionMisconceptions: { d: MC } })).join()).toMatch(/does not have/);
  });

  it("rejects a misconception outside the subject's catalogue", () => {
    expect(issuesFor(question({ optionMisconceptions: { b: "sec.maths-test.mc.unknown" } })).join()).toMatch(/not in the sec.maths-test catalogue/);
  });

  it("rejects a probe from a subtopic the misconception does not list", () => {
    const m = misconception({ subtopicIds: ["sec.maths-test.algebra.other"] });
    expect(issuesFor(question(), m).join()).toMatch(/does not list/);
  });

  it("rejects unknown probes and lessons", () => {
    const m = misconception({ remedy: { lessonIds: [`${ST}.lesson`], probeQuestionIds: [`${ST}.q999`] } });
    const messages = issuesFor(question(), m).join();
    expect(messages).toMatch(/Unknown lesson/);
    expect(messages).toMatch(/Unknown probe question/);
  });

  it("requires ids namespaced under the file's subject", () => {
    const parsed = misconceptionFileSchema.safeParse({ subjectId: "sec.physics", misconceptions: [misconception()] });
    expect(parsed.success).toBe(false);
  });
});

describe("toPublicQuestion", () => {
  it("never sends optionMisconceptions to the client", () => {
    const pub = toPublicQuestion(question()) as Record<string, unknown>;
    expect(pub).not.toHaveProperty("optionMisconceptions");
    expect(pub).not.toHaveProperty("distractorRationale");
    expect(pub).not.toHaveProperty("correctOptionId");
    expect(JSON.stringify(pub)).not.toContain(MC);
  });
});
