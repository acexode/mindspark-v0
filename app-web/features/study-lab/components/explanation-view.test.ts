import { describe, expect, it } from "vitest";
import { segmentExplanation } from "./explanation-view";

describe("segmentExplanation", () => {
  it("splits a sentence followed straight away by bullets into a paragraph and a list", () => {
    expect(segmentExplanation("The idea in one line.\n- First point\n- Second point\n\nMore detail here.")).toEqual([
      { kind: "paragraph", text: "The idea in one line." },
      { kind: "list", items: ["First point", "Second point"] },
      { kind: "paragraph", text: "More detail here." },
    ]);
  });

  it("turns part lines into headings and keeps the order", () => {
    expect(segmentExplanation("Part 1 of 2\nFirst part text.\n\nPart 2 of 2\nSecond part text.")).toEqual([
      { kind: "part", text: "Part 1 of 2" },
      { kind: "paragraph", text: "First part text." },
      { kind: "part", text: "Part 2 of 2" },
      { kind: "paragraph", text: "Second part text." },
    ]);
  });

  it("accepts other bullet marks and leaves unrecognised text alone", () => {
    expect(segmentExplanation("* star\n• dot\nplain words")).toEqual([
      { kind: "list", items: ["star", "dot"] },
      { kind: "paragraph", text: "plain words" },
    ]);
  });
});

describe("segmentExplanation headings", () => {
  it("turns markdown-style heading lines into headings, whatever the level", () => {
    expect(segmentExplanation("## Key ideas\nFirst idea.\n\n### **Examples**\n- One")).toEqual([
      { kind: "heading", text: "Key ideas" },
      { kind: "paragraph", text: "First idea." },
      { kind: "heading", text: "Examples" },
      { kind: "list", items: ["One"] },
    ]);
  });
});
