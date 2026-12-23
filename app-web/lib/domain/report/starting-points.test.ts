import { describe, expect, it } from "vitest";
import { startingPointsLine, type StartingPoint } from "./starting-points";

const maths: StartingPoint = { subject: "Mathematics", lesson: "Ratio and Proportion", fromBeginning: false, at: "2026-12-23T10:00:00.000Z" };
const english: StartingPoint = { subject: "English Language", lesson: "Nouns", fromBeginning: true, at: "2026-12-23T11:00:00.000Z" };

describe("the report's line about where a student started", () => {
  it("is missing when no check was finished", () => expect(startingPointsLine([], "student")).toBeNull());

  it("names each subject's first lesson and the day, once", () => {
    expect(startingPointsLine([maths, english], "student")).toBe(
      "Mathematics at “Ratio and Proportion” and English Language at the beginning, “Nouns”, on 23 December 2026. You can open the lessons before that any time.",
    );
  });

  it("tells a parent that lessons passed over are not counted as studied", () => {
    expect(startingPointsLine([maths], "parent")).toBe("Mathematics at “Ratio and Proportion”, on 23 December 2026. Lessons before that were passed over after a short check. They do not count as studied.");
  });

  it("dates each subject when the checks were on different days, by the Lagos calendar", () => {
    expect(startingPointsLine([{ ...maths, at: "2026-12-20T23:30:00.000Z" }, english], "student")).toContain("“Ratio and Proportion”, on 21 December 2026 and English Language");
  });

  it("says nothing about earlier lessons when there are none, and copes with nothing left ahead", () => {
    expect(startingPointsLine([english], "parent")).toBe("English Language at the beginning, “Nouns”, on 23 December 2026.");
    expect(startingPointsLine([{ ...maths, lesson: null }], "student")).toMatch(/^Mathematics with every lesson for the class already behind, on 23/);
  });
});
