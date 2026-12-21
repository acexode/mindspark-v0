import { describe, expect, it } from "vitest";
import { hasBlocks, replyBlocks } from "./reply-blocks";

describe("replyBlocks", () => {
  it("leaves a plain reply as one paragraph with its line breaks", () => {
    const blocks = replyBlocks("First line.\nSecond line with $x = 2$.");
    expect(blocks).toEqual([{ kind: "paragraph", text: "First line.\nSecond line with $x = 2$." }]);
    expect(hasBlocks(blocks)).toBe(false);
  });

  it("finds headings, bullet and numbered lists, keeping a numbered list together across blank lines", () => {
    const text = "### Steps to solve\n1. Subtract 3 from both sides.\n\n2. Divide by **2**.\n\nThings to watch:\n- Signs\n* Units\n• Checking";
    expect(replyBlocks(text)).toEqual([
      { kind: "heading", level: 3, text: "Steps to solve" },
      { kind: "list", ordered: true, start: 1, items: ["Subtract 3 from both sides.", "Divide by **2**."] },
      { kind: "paragraph", text: "Things to watch:" },
      { kind: "list", ordered: false, items: ["Signs", "Units", "Checking"] },
    ]);
  });

  it("joins a continuation line to its item and flattens a nested list", () => {
    expect(replyBlocks("1. Expand the brackets\n   so nothing is left inside.\n   - check each term\n2. Collect like terms")).toEqual([
      { kind: "list", ordered: true, start: 1, items: ["Expand the brackets so nothing is left inside.", "check each term", "Collect like terms"] },
    ]);
  });

  it("never splits a displayed formula across blocks", () => {
    const text = "Use this:\n$$\n- b \\pm \\sqrt{b^2 - 4ac}\n$$\n- then divide by $2a$";
    const blocks = replyBlocks(text);
    expect(blocks[0]).toEqual({ kind: "paragraph", text: "Use this:\n$$\n- b \\pm \\sqrt{b^2 - 4ac}\n$$" });
    expect(blocks[1]).toEqual({ kind: "list", ordered: false, items: ["then divide by $2a$"] });
  });

  it("does not take italics or a bold line for a list or heading", () => {
    expect(replyBlocks("*Note* this.\n#hashtag")).toEqual([{ kind: "paragraph", text: "*Note* this.\n#hashtag" }]);
    expect(replyBlocks("## **Key idea**")).toEqual([{ kind: "heading", level: 2, text: "Key idea" }]);
  });

  it("keeps an ordered list's starting number", () => {
    expect(replyBlocks("3. Third\n4. Fourth")).toEqual([{ kind: "list", ordered: true, start: 3, items: ["Third", "Fourth"] }]);
  });
});
