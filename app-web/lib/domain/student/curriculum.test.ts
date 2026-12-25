import { describe, expect, it } from "vitest";
import { experienceFor } from "./experience";
import { classLadder, CURRICULA, curriculumOf, curriculumOfClass, examTargetsOf, isIgcse, schoolClassesOf, targetsFor } from "./curriculum";
import { subjectGlyph } from "./subject-glyph";
import { SECONDARY_CLASS_LEVELS, UNDERGRADUATE_CLASS_LEVELS } from "./types";

describe("curriculum", () => {
  it("is read from the class, and only the two IGCSE years are IGCSE", () => {
    const igcse = [...SECONDARY_CLASS_LEVELS, ...UNDERGRADUATE_CLASS_LEVELS].filter((c) => curriculumOfClass(c) === "igcse");
    expect(igcse).toEqual(["IGCSE1", "IGCSE2"]);
    expect(curriculumOf({ classLevel: "SS2" })).toBe("nigerian");
    expect(isIgcse({ classLevel: "IGCSE2" })).toBe(true);
    expect(curriculumOfClass("")).toBe("nigerian");
  });

  it("gives each curriculum its own ladder of classes, sharing none", () => {
    expect(schoolClassesOf("nigerian")).toEqual(["JSS1", "JSS2", "JSS3", "SS1", "SS2", "SS3"]);
    expect(classLadder("IGCSE1")).toEqual(["IGCSE1", "IGCSE2"]);
    expect(classLadder("Year3")).toEqual([...UNDERGRADUATE_CLASS_LEVELS]);
    for (const c of CURRICULA) expect(schoolClassesOf(c.id)).toContain(c.startClass);
  });

  it("keeps only the exams of the student's own curriculum", () => {
    expect(examTargetsOf("igcse")).toEqual(["IGCSE"]);
    expect(targetsFor("IGCSE1", ["WAEC", "IGCSE"])).toEqual(["IGCSE"]);
    expect(targetsFor("IGCSE1", ["JAMB"])).toEqual(["none"]);
    expect(targetsFor("SS2", ["JAMB", "WAEC"])).toEqual(["JAMB", "WAEC"]);
    expect(targetsFor("JSS1", ["none"])).toEqual(["none"]);
  });

  it("gives an IGCSE subject its own letters in its badge", () => {
    expect(["IGCSE Mathematics", "Mathematics", "MTH 101"].map(subjectGlyph)).toEqual(["MAT", "MAT", "MTH"]);
  });

  it("opens every lesson to an IGCSE student and changes nothing for the others", () => {
    expect(experienceFor({ educationLevel: "secondary", classLevel: "IGCSE1" })).toMatchObject({ progressionMode: "open", gamification: true });
    expect(experienceFor({ educationLevel: "secondary", classLevel: "SS2" }).progressionMode).toBe("sequential");
    expect(experienceFor({ educationLevel: "undergraduate", classLevel: "Year1" }).gamification).toBe(false);
  });
});
