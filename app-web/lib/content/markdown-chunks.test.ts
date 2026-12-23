import { describe, expect, it } from "vitest";
import { markdownChunks } from "./markdown-chunks";

describe("markdownChunks", () => {
  it("cuts at blank lines", () => {
    expect(markdownChunks("## One\n\nTwo\n\n\nThree")).toEqual(["## One", "Two", "Three"]);
  });

  it("keeps code with a blank line in one piece", () => {
    const code = "```python\nclass A:\n    pass\n\na = A()\n```";
    expect(markdownChunks(`Before\n\n${code}\n\nAfter`)).toEqual(["Before", code, "After"]);
  });
});
