import { describe, expect, it } from "vitest";
import { buildContentIndex } from "./loader";
import { preparedSkillFileSchema, type PreparedSkill } from "./skills-schema";
import { validatePreparedSkills } from "./skills-validate";

const SUBTOPIC = "sec.mathematics.algebra.quadratic-equations";
const provenance = { sources: [{ id: "t", title: "Test", type: "authored" as const }], reviewStatus: "draft" as const, verified: false };

/** Built once: reading every content file per test would be slow. Each test swaps in its own prepared output. */
const base = buildContentIndex();

function withPrepared(prepared: PreparedSkill) {
  const index = { ...base, preparedSkillById: new Map([[prepared.id, prepared]]) };
  return validatePreparedSkills(index).map((issue) => issue.message);
}

function notes(items: unknown[]): PreparedSkill {
  return preparedSkillFileSchema.parse({
    id: `${SUBTOPIC}.handwritten`,
    subtopicId: SUBTOPIC,
    skill: "handwritten",
    kind: "notes",
    output: { title: "Quadratics", sections: [{ heading: "Basics", items }] },
    provenance,
  });
}

describe("prepared skill validation", () => {
  it("accepts an item that quotes its lesson", () => {
    expect(withPrepared(notes([{ kind: "point", text: "Do not lose the negative root.", sourceRef: "Do not lose the negative root" }]))).toEqual([]);
  });

  it("rejects a claim the lesson never makes", () => {
    const messages = withPrepared(notes([{ kind: "point", text: "Quadratics always have two roots.", sourceRef: "always has exactly two real roots" }]));
    expect(messages.join()).toMatch(/sourceRef not found/);
  });

  it("requires a source on every item that states something", () => {
    expect(withPrepared(notes([{ kind: "point", text: "An unsourced point." }])).join()).toMatch(/no sourceRef/);
  });

  it("rejects maths that KaTeX cannot render", () => {
    const messages = withPrepared(notes([{ kind: "math", latex: "\\frac{1}{", sourceRef: "Do not lose the negative root" }]));
    expect(messages.join()).toMatch(/Maths does not render/);
  });

  it("rejects bold that wraps maths, which would render as stray asterisks", () => {
    const messages = withPrepared(notes([{ kind: "point", text: "Gather the **$x$ terms** together.", sourceRef: "Do not lose the negative root" }]));
    expect(messages.join()).toMatch(/Bold must not wrap maths/);
  });

  it("rejects an arrow note with nothing to point at", () => {
    expect(withPrepared(notes([{ kind: "arrow-note", text: "look!" }])).join()).toMatch(/must follow/);
  });

  it("rejects figures that are not the lesson's own", () => {
    const messages = withPrepared(notes([{ kind: "figure", figureId: "/figures/elsewhere.svg", caption: "A borrowed figure" }]));
    expect(messages.join()).toMatch(/not one of this lesson's images/);
  });

  it("keeps sticky notes short and numerous enough", () => {
    const long = "word ".repeat(30).trim();
    const prepared = preparedSkillFileSchema.parse({
      id: `${SUBTOPIC}.sticky-notes`,
      subtopicId: SUBTOPIC,
      skill: "sticky-notes",
      kind: "cards",
      output: { title: "Quadratics", cards: [{ id: "c1", front: long, sourceRef: "Do not lose the negative root" }] },
      provenance,
    });
    const messages = withPrepared(prepared).join();
    expect(messages).toMatch(/at most 25/);
    expect(messages).toMatch(/at least 6/);
  });

  it("rejects an output kind its skill does not render", () => {
    const prepared = preparedSkillFileSchema.parse({
      id: `${SUBTOPIC}.sticky-notes`,
      subtopicId: SUBTOPIC,
      skill: "sticky-notes",
      kind: "notes",
      output: { title: "Quadratics", sections: [{ heading: "Basics", items: [{ kind: "point", text: "Do not lose the negative root.", sourceRef: "Do not lose the negative root" }] }] },
      provenance,
    });
    expect(withPrepared(prepared).join()).toMatch(/renders "cards"/);
  });

  it("insists the id names its subtopic and skill", () => {
    const result = preparedSkillFileSchema.safeParse({ ...notes([{ kind: "point", text: "abc def", sourceRef: "Do not lose the negative root" }]), id: `${SUBTOPIC}.other` });
    expect(result.success).toBe(false);
  });
});
