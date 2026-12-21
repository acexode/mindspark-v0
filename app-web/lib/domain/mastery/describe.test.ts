import { describe, expect, it } from "vitest";
import { describeMasteryChange, signedDelta } from "./describe";

describe("describeMasteryChange", () => {
  it("shows a gain and the new score", () => {
    expect(describeMasteryChange(5, 45)).toBe("Mastery +5 → 45%");
  });

  it("shows a loss with a real minus sign", () => {
    expect(describeMasteryChange(-3, 42)).toBe("Mastery −3 → 42%");
  });

  it("never says +0: a wrong answer at 0% stays at 0%", () => {
    expect(describeMasteryChange(0, 0)).toBe("Mastery stays at 0%");
    expect(describeMasteryChange(0, 100)).toBe("Mastery stays at 100%");
    expect(describeMasteryChange(0, 0)).not.toContain("+");
  });
});

describe("signedDelta", () => {
  it("signs gains and losses, and leaves zero bare", () => {
    expect(signedDelta(7)).toBe("+7");
    expect(signedDelta(-2)).toBe("−2");
    expect(signedDelta(0)).toBe("0");
  });
});
