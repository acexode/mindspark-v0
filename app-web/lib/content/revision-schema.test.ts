import { describe, expect, it } from "vitest";
import { citedSubtopicIds, revisionCardSchema } from "./revision-schema";
import { validateRevisionCards } from "./revision-validate";
import type { ContentIndex } from "./loader";

const provenance = {
  sources: [{ id: "mindspark-lessons", title: "Mindspark lessons for this topic", type: "authored" as const }],
  reviewStatus: "published" as const,
  verified: false,
};

const card = {
  id: "sec.mathematics.algebra.revision",
  topicId: "sec.mathematics.algebra",
  title: "Algebra",
  summary: "Expressions, equations and how to solve them.",
  sections: [
    {
      kind: "definitions",
      title: "Key definitions",
      items: [{ term: "Coefficient", text: "The number multiplying a variable, as 3 in $3x$.", subtopicId: "sec.mathematics.algebra.expressions" }],
    },
    {
      kind: "formulas",
      title: "Formulas",
      items: [{ label: "Quadratic formula", latex: "x = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}", subtopicId: "sec.mathematics.algebra.quadratic-equations" }],
    },
  ],
  provenance,
};

function indexWith(raw: unknown, lessons: string[]): ContentIndex {
  const parsed = revisionCardSchema.parse(raw);
  return {
    topicById: new Map([
      [
        "sec.mathematics.algebra",
        {
          topic: { subtopics: [{ id: "sec.mathematics.algebra.expressions" }, { id: "sec.mathematics.algebra.quadratic-equations" }] },
        },
      ],
    ]),
    lessonBySubtopicId: new Map(lessons.map((id) => [id, {}])),
    revisionByTopicId: new Map([[parsed.topicId, parsed]]),
  } as unknown as ContentIndex;
}

describe("revision card schema", () => {
  it("accepts a well-formed card and lists the subtopics it cites", () => {
    const parsed = revisionCardSchema.parse(card);
    expect(citedSubtopicIds(parsed)).toEqual(["sec.mathematics.algebra.expressions", "sec.mathematics.algebra.quadratic-equations"]);
  });

  it("requires the id to be `{topicId}.revision`", () => {
    expect(revisionCardSchema.safeParse({ ...card, id: "sec.mathematics.geometry.revision" }).success).toBe(false);
  });

  it("rejects diagrams outside /figures/revision/", () => {
    const withDiagram = {
      ...card,
      sections: [...card.sections, { kind: "diagram", title: "Graph", src: "/figures/maths/x.svg", alt: "A parabola graph", subtopicId: "sec.mathematics.algebra.expressions" }],
    };
    expect(revisionCardSchema.safeParse(withDiagram).success).toBe(false);
  });
});

describe("revision card references", () => {
  it("passes when every cited subtopic has a lesson and the maths renders", () => {
    const issues = validateRevisionCards(indexWith(card, ["sec.mathematics.algebra.expressions", "sec.mathematics.algebra.quadratic-equations"]));
    expect(issues).toEqual([]);
  });

  it("flags a cited subtopic with no lesson, and one outside the topic", () => {
    const stray = structuredClone(card);
    stray.sections[0].items[0].subtopicId = "sec.mathematics.geometry.angles";
    const issues = validateRevisionCards(indexWith(stray, ["sec.mathematics.algebra.expressions"]));
    expect(issues.map((i) => i.message)).toEqual([
      "Cites a subtopic outside sec.mathematics.algebra: sec.mathematics.geometry.angles",
      "Cites a subtopic with no lesson to draw on: sec.mathematics.algebra.quadratic-equations",
    ]);
  });

  it("flags maths that KaTeX cannot render", () => {
    const broken = structuredClone(card);
    broken.sections[1].items[0] = { ...card.sections[1].items[0], latex: "\\frac{1}{" };
    const issues = validateRevisionCards(indexWith(broken, ["sec.mathematics.algebra.expressions", "sec.mathematics.algebra.quadratic-equations"]));
    expect(issues).toHaveLength(1);
    expect(issues[0].message).toMatch(/Maths does not render/);
  });
});
