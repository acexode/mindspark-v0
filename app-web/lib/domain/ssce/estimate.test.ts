import { describe, expect, it } from "vitest";
import { objectiveEstimate } from "./estimate";

describe("objective estimate", () => {
  it("starts at the 40% prior with no evidence and asks for more", () => {
    const e = objectiveEstimate(["a"], {});
    expect(e.percent).toBe(40);
    expect(e.enough).toBe(false);
    expect(e.reason).toMatch(/10 more/);
  });

  it("pulls a small perfect run toward 40% and lists the weakest lines", () => {
    const stats = {
      a: { attempts: 10, correct: 10, recent: [] },
      b: { attempts: 5, correct: 1, recent: [] },
      other: { attempts: 50, correct: 0, recent: [] },
    };
    const e = objectiveEstimate(["a", "b"], stats);
    expect(e.answered).toBe(15);
    expect(e.percent).toBe(Math.round(((11 + 4) / 25) * 100));
    expect(e.enough).toBe(true);
    expect(e.weakest.map((w) => w.lineId)).toEqual(["b", "a"]);
  });
});
