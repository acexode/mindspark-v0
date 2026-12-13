import { describe, expect, it } from "vitest";
import { gradeFor, isCredit, pointsToCredit } from "./grades";

const BANDS = [
  { grade: "A1", min: 75, label: "Excellent" },
  { grade: "B3", min: 65, label: "Good" },
  { grade: "C6", min: 50, label: "Credit" },
  { grade: "E8", min: 40, label: "Pass" },
  { grade: "F9", min: 0, label: "Fail" },
];

describe("WAEC grades", () => {
  it("places a percentage in its band, inclusive of the band's minimum", () => {
    expect(gradeFor(75, BANDS).grade).toBe("A1");
    expect(gradeFor(74, BANDS).grade).toBe("B3");
    expect(gradeFor(50, BANDS).grade).toBe("C6");
    expect(gradeFor(49, BANDS).grade).toBe("E8");
    expect(gradeFor(-5, BANDS).grade).toBe("F9");
    expect(gradeFor(140, BANDS).grade).toBe("A1");
  });

  it("treats the credit grade and anything above it as a credit", () => {
    expect(isCredit("C6", BANDS, "C6")).toBe(true);
    expect(isCredit("A1", BANDS, "C6")).toBe(true);
    expect(isCredit("E8", BANDS, "C6")).toBe(false);
    expect(isCredit("Z0", BANDS, "C6")).toBe(false);
  });

  it("says how far a score is from a credit", () => {
    expect(pointsToCredit(42, BANDS, "C6")).toBe(8);
    expect(pointsToCredit(61, BANDS, "C6")).toBe(0);
  });
});
