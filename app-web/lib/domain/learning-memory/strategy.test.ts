import { describe, expect, it } from "vitest";
import { tutorEventMode } from "./strategy";

describe("tutorEventMode", () => {
  it("names the help strategy memory can credit", () => {
    expect(tutorEventMode({ alternateExplanation: true, mode: "hint", onQuestion: true })).toBe("alternate");
    expect(tutorEventMode({ skillId: "analogy", onQuestion: false })).toBe("analogy");
    expect(tutorEventMode({ skillId: "visualise", onQuestion: false })).toBe("diagram");
    expect(tutorEventMode({ skillId: "socrates", mode: "hint", onQuestion: false })).toBe("hint");
    expect(tutorEventMode({ mode: "hint", onQuestion: true })).toBe("hint");
    expect(tutorEventMode({ mode: "explain", onQuestion: true })).toBe("worked-example");
  });

  it("falls back to the plain mode, which memory does not credit", () => {
    expect(tutorEventMode({ mode: "explain", onQuestion: false })).toBe("explain");
    expect(tutorEventMode({ mode: "check-my-thinking", onQuestion: true })).toBe("check-my-thinking");
    expect(tutorEventMode({ skillId: "mnemonics", onQuestion: false })).toBe("skill");
    expect(tutorEventMode({ onQuestion: false })).toBe("explain");
  });
});
