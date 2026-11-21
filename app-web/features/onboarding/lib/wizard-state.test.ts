import { describe, expect, it } from "vitest";
import { defaultWizardData, stepError } from "./wizard-state";

describe("defaultWizardData", () => {
  it("starts secondary students in SS2 and undergraduates in Year1", () => {
    expect(defaultWizardData("secondary", "Ada", "").classLevel).toBe("SS2");
    expect(defaultWizardData("undergraduate", "Ada", "mbbs")).toMatchObject({ classLevel: "Year1", programmeId: "mbbs" });
  });
});

describe("stepError", () => {
  const ids = new Set(["sec.maths", "sec.biology"]);

  it("needs a name on the first step", () => {
    expect(stepError(1, defaultWizardData("secondary", "", ""), ids)).toMatch(/name/i);
    expect(stepError(1, defaultWizardData("secondary", "Ada", ""), ids)).toBeNull();
  });

  it("needs at least one available course on the courses step", () => {
    const data = defaultWizardData("secondary", "Ada", "");
    expect(stepError(3, data, ids)).toMatch(/subject/i);
    expect(stepError(3, { ...data, selectedSubjects: ["sec.gone"] }, ids)).not.toBeNull();
    expect(stepError(3, { ...data, selectedSubjects: ["sec.maths"] }, ids)).toBeNull();
  });

  it("words the courses message for undergraduates", () => {
    expect(stepError(3, defaultWizardData("undergraduate", "Ada", "mbbs"), ids)).toMatch(/course/i);
  });

  it("never blocks the optional steps", () => {
    const data = defaultWizardData("secondary", "Ada", "");
    for (const step of [2, 4, 5, 6]) expect(stepError(step, data, ids)).toBeNull();
  });
});
