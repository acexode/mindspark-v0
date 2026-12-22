import { describe, expect, it } from "vitest";
import { homeFocus } from "./home-focus";

describe("homeFocus", () => {
  it("puts short, time-bound pattern work before a root cause", () => {
    expect(homeFocus("follow-up", true)).toBe("pattern");
    expect(homeFocus("finish-check", true)).toBe("pattern");
    expect(homeFocus("check", true)).toBe("pattern");
  });

  it("puts a root cause before a confirmed pattern's fix", () => {
    expect(homeFocus("fix", true)).toBe("root-cause");
  });

  it("shows whichever there is when only one is", () => {
    expect(homeFocus("fix", false)).toBe("pattern");
    expect(homeFocus(null, true)).toBe("root-cause");
    expect(homeFocus(null, false)).toBeNull();
  });
});
