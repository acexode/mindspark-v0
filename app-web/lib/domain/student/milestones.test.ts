import { describe, expect, it } from "vitest";
import { milestones, nextMilestoneHint } from "./milestones";

describe("milestones", () => {
  it("marks what is earned and shows progress on the rest", () => {
    const list = milestones({ answered: 12, streak: 1, masteredUnits: 0 });
    expect(list.find((m) => m.id === "answers-10")).toMatchObject({ earned: true, progress: "Done" });
    expect(list.find((m) => m.id === "answers-50")).toMatchObject({ earned: false, progress: "12 / 50" });
    expect(list.find((m) => m.id === "mastered-1")?.earned).toBe(false);
  });

  it("points at the nearest goal", () => {
    const input = { answered: 12, streak: 1, masteredUnits: 0 };
    expect(nextMilestoneHint(milestones(input), input)).toBe("38 more questions to answer to reach 50.");
  });

  it("has nothing to point at once everything is earned", () => {
    const input = { answered: 500, streak: 30, masteredUnits: 4 };
    expect(nextMilestoneHint(milestones(input), input)).toBeNull();
  });
});
