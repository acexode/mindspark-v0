import { describe, expect, it } from "vitest";
import type { ContentBlock } from "@/lib/content/schema";
import { cleanSelection, resolveSelection } from "./selection";
import { groundLiveNotes, preparedNotesForSelection } from "./selection-notes";

const blocks = [
  { type: "hook", text: "Imagine a balance." },
  { type: "text", markdown: "An **equation** is a statement that two expressions are equal." },
  { type: "check", questionId: "sec.mathematics.algebra.linear-equations.q01" },
  { type: "text", markdown: "Whatever you do to one side, you must do to the other side." },
] as unknown as ContentBlock[];

describe("selection input", () => {
  it("collapses whitespace and caps length", () => {
    expect(cleanSelection("  two\n\n expressions   are ")).toBe("two expressions are");
    expect(cleanSelection("a".repeat(5000))).toHaveLength(1500);
  });

  it("reads the passage from the lesson's own blocks and checks the quote against it", () => {
    const resolved = resolveSelection(blocks, { text: "two expressions are equal", blocks: [1, 1, 99] });
    expect(resolved).toMatchObject({ grounded: true, blocks: [1] });
    expect(resolved?.passage).toContain("statement that two expressions");
  });

  it("never passes a check question's text along, and flags a quote it cannot find", () => {
    const resolved = resolveSelection(blocks, { text: "something else entirely", blocks: [2] });
    expect(resolved?.passage).toBe("");
    expect(resolved?.grounded).toBe(false);
  });

  it("rejects an empty selection", () => {
    expect(resolveSelection(blocks, { text: " ", blocks: [1] })).toBeNull();
  });
});

describe("sticky notes from a selection", () => {
  const passage = "An equation is a statement that two expressions are equal.";

  it("uses reviewed notes whose source is inside the passage", () => {
    const set = {
      title: "Equations",
      cards: [
        { id: "c1", front: "Equation: two equal expressions", sourceRef: "statement that two expressions are equal" },
        { id: "c2", front: "Balance both sides", sourceRef: "you must do to the other side" },
        { id: "c3", front: "An equation has an equals sign", sourceRef: "An equation is a statement" },
      ],
    };
    expect(preparedNotesForSelection(set, passage, "")?.cards.map((c) => c.id)).toEqual(["c1", "c2"]);
    expect(preparedNotesForSelection({ title: "x", cards: [set.cards[0]] }, passage, "")).toBeNull();
  });

  it("drops model notes that do not quote the passage or run long", () => {
    const set = groundLiveNotes(
      {
        title: "Equations",
        cards: [
          { front: "Equation: two equal expressions", sourceRef: "two expressions are equal" },
          { front: "Made up fact", sourceRef: "this is not in the lesson" },
          { front: "Statement of equality", sourceRef: "An equation is a statement" },
          { front: "word ".repeat(30), sourceRef: "An equation is a statement" },
        ],
      },
      passage,
      "",
    );
    expect(set?.cards.map((c) => c.front)).toEqual(["Equation: two equal expressions", "Statement of equality"]);
    expect(set?.cards.map((c) => c.id)).toEqual(["c1", "c2"]);
  });
});

describe("prepared notes, narrowed to the highlight", () => {
  it("prefers notes quoting the highlighted words over the rest of the block", () => {
    const set = {
      title: "Equations",
      cards: [
        { id: "c1", front: "One", sourceRef: "two expressions are equal" },
        { id: "c2", front: "Two", sourceRef: "An equation is a statement" },
        { id: "c3", front: "Three", sourceRef: "Whatever you do to one side" },
      ],
    };
    const passage = "An equation is a statement that two expressions are equal. Whatever you do to one side, do to the other.";
    const quote = "An equation is a statement that two expressions are equal.";
    expect(preparedNotesForSelection(set, passage, quote)?.cards.map((c) => c.front)).toEqual(["One", "Two"]);
  });
});
