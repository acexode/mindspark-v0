import { describe, expect, it } from "vitest";
import { checkNumeric, expectedValue, roundTo, within, type NumericKey } from "./numeric";
import { convert, familyUnits, formatQuantity, parseNumberInput } from "./units";

describe("units", () => {
  it("converts within a family", () => {
    expect(convert(250, "cm", "m")).toBeCloseTo(2.5);
    expect(convert(1, "m2", "cm2")).toBeCloseTo(10000);
    expect(convert(225, "kNGN", "NGN")).toBe(225000);
    expect(convert(222.545, "cm3-section", "mm3-section")).toBeCloseTo(222545);
    expect(convert(2.76, "kWh", "Wh")).toBeCloseTo(2760);
  });

  it("lists a family's units smallest first", () => {
    expect(familyUnits("length")).toEqual(["mm", "cm", "m", "km"]);
    expect(familyUnits("money")).toEqual(["NGN", "kNGN", "mNGN"]);
  });

  it("formats quantities as a student reads them", () => {
    expect(formatQuantity(283824, "NGN")).toBe("₦283,824");
    expect(formatQuantity(225, "kNGN")).toBe("₦225 thousand");
    expect(formatQuantity(22.68, "m2")).toBe("22.68 m²");
    expect(formatQuantity(18, "count", "cartons")).toBe("18 cartons");
    expect(formatQuantity(12.5, "percent")).toBe("12.5%");
  });

  it("reads typed numbers with separators, a naira sign or a percent sign", () => {
    expect(parseNumberInput("45,000")).toBe(45000);
    expect(parseNumberInput("45 000")).toBe(45000);
    expect(parseNumberInput("₦283,824")).toBe(283824);
    expect(parseNumberInput("12.5%")).toBe(12.5);
    expect(parseNumberInput(".5")).toBe(0.5);
    expect(parseNumberInput("−3")).toBe(-3);
    for (const bad of ["", "abc", "4,50", "1.2.3", "12e3", "4 5"]) expect(parseNumberInput(bad)).toBeNull();
  });
});

describe("rounding", () => {
  it("rounds to a step without float surprises", () => {
    expect(roundTo(17.325, 1, "up")).toBe(18);
    expect(roundTo(18, 1, "up")).toBe(18);
    expect(roundTo(5975, 100, "up")).toBe(6000);
    expect(roundTo(3.625, 0.01, "nearest")).toBe(3.63);
    expect(roundTo(3.411765, 0.01, "nearest")).toBe(3.41);
    expect(roundTo(2.5, 1, "down")).toBe(2);
    expect(roundTo(1.1 * 3, 1, "up")).toBe(4);
  });

  it("checks tolerance as an absolute or a percent", () => {
    expect(within(22.68, 22.675, { absolute: 0.01 })).toBe(true);
    expect(within(22.7, 22.68, { absolute: 0.01 })).toBe(false);
    expect(within(31.5, 31.667, { percent: 1 })).toBe(true);
    expect(within(31, 31.667, { percent: 1 })).toBe(false);
  });
});

describe("checkNumeric", () => {
  const area: NumericKey = { answer: 22.68, unit: "m2", tolerance: { absolute: 0.01 } };
  const money: NumericKey = { answer: 225000, unit: "NGN", tolerance: { absolute: 1 } };
  const cartons: NumericKey = { answer: 17.325, unit: "count", noun: "cartons", rounding: { mode: "up", step: 1, why: "shops sell whole cartons." } };
  const length: NumericKey = { answer: 250, unit: "cm" };

  it("accepts the right value in the key's unit", () => {
    expect(checkNumeric(area, 22.68, "m2")).toMatchObject({ ok: true, note: null });
  });

  it("accepts the same quantity in another unit, and says so (cm against m)", () => {
    const check = checkNumeric(length, 2.5, "m");
    expect(check).toMatchObject({ ok: true, note: "converted" });
    expect(check.message).toContain("2.5 m is 250 cm");
    expect(checkNumeric(area, 226800, "cm2").ok).toBe(true);
  });

  it("accepts naira in thousands", () => {
    expect(checkNumeric(money, 225, "kNGN")).toMatchObject({ ok: true, note: "converted" });
  });

  it("names the unit slip when the number fits the key's unit but another was picked", () => {
    const check = checkNumeric(length, 250, "m");
    expect(check).toMatchObject({ ok: false, note: "unit-picked" });
    expect(check.message).toContain("right in cm");
  });

  it("spots a thousands slip in naira without giving the number", () => {
    const check = checkNumeric(money, 225, "NGN");
    expect(check).toMatchObject({ ok: false, note: "power-of-ten" });
    expect(check.message).toContain("1,000 times too small");
    expect(check.message).toContain("thousands of naira");
    expect(check.message).not.toContain("225,000");
  });

  it("spots an area converted by 100 instead of 10,000", () => {
    const check = checkNumeric(area, 2268, "cm2");
    expect(check.note).toBe("power-of-ten");
    expect(check.message).toContain("10,000");
  });

  it("refuses a unit from another family", () => {
    expect(checkNumeric(area, 22.68, "m")).toMatchObject({ ok: false, note: "other-family" });
  });

  it("wants the rounded value and explains rounding up", () => {
    expect(expectedValue(cartons)).toBe(18);
    expect(checkNumeric(cartons, 18, "count").ok).toBe(true);
    const exact = checkNumeric(cartons, 17.325, "count");
    expect(exact).toMatchObject({ ok: false, note: "rounding" });
    expect(exact.message).toContain("Round up");
    expect(checkNumeric(cartons, 17, "count")).toMatchObject({ ok: false, note: "rounding" });
    expect(checkNumeric(cartons, 19, "count")).toMatchObject({ ok: false, note: null });
  });

  it("accepts an unrounded value that rounds to the answer when rounding is only to the nearest step", () => {
    const gpa: NumericKey = { answer: 58 / 17, unit: "count", noun: "out of 5", rounding: { mode: "nearest", step: 0.01, why: "GPAs have two decimals." } };
    expect(checkNumeric(gpa, 3.41, "count")).toMatchObject({ ok: true, note: null });
    expect(checkNumeric(gpa, 3.4118, "count")).toMatchObject({ ok: true, note: "rounding-accepted" });
    expect(checkNumeric(gpa, 3.42, "count").ok).toBe(false);
    expect(checkNumeric(gpa, 4.14, "count").ok).toBe(false);
  });

  it("uses half a percent when a stage gives no tolerance", () => {
    expect(checkNumeric(length, 251, "cm").ok).toBe(true);
    expect(checkNumeric(length, 252, "cm").ok).toBe(false);
  });
});
