import { describe, expect, it } from "vitest";
import type { ContentBlock } from "@/lib/content/schema";
import { lessonSegments } from "./lesson";

const blocks = [
  { type: "text", markdown: "## Squares\n\nA square of $x$ is $x^2$. It is never negative." },
  { type: "image", src: "/a.png", alt: "", caption: "A decorative border" },
  { type: "table", headers: ["Shape", "Sides"], rows: [["Triangle", "3"]] },
  { type: "list", style: "number", items: ["Add", "Subtract"] },
  { type: "check", questionId: "q1" },
] as ContentBlock[];

describe("lessonSegments", () => {
  const segments = lessonSegments({
    title: "Powers",
    blocks,
    questions: { q1: { id: "q1", stem: "What is $3^2$?", options: [{ id: "a", text: "6" }, { id: "b", text: "9" }] } },
    optionOrder: { q1: ["b", "a"] },
  });
  const said = segments.map((s) => s.speech);

  it("reads the title, then each block in order, with maths spoken", () => {
    expect(said.slice(0, 4)).toEqual(["Powers", "Squares", "A square of x is x squared.", "It is never negative."]);
    expect(segments[3]).toMatchObject({ target: { scope: "block", block: 0, part: 1 }, mark: "It is never negative." });
  });

  it("skips a decorative image but keeps its caption at the caption's part", () => {
    expect(segments.find((s) => s.speech === "A decorative border")?.target).toEqual({ scope: "block", block: 1, part: 1 });
    expect(said.some((s) => s.startsWith("Picture"))).toBe(false);
  });

  it("reads a table row by row against its headers, and numbers a numbered list", () => {
    expect(said).toContain("A table with 1 row. The columns are Shape and Sides.");
    expect(said).toContain("Shape: Triangle. Sides: 3");
    expect(said).toContain("1. Add");
  });

  it("reads a check question with its options in the order they are shown", () => {
    expect(said.slice(-4)).toEqual(["Quick check.", "What is 3 squared?", "A: 9", "B: 6"]);
    expect(segments.at(-2)?.target).toEqual({ scope: "block", block: 4, part: undefined, selector: '[data-option-id="b"]' });
  });
});
