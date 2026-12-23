import { describe, expect, it } from "vitest";
import { mixOptions, pointsAtOptions } from "./option-order";

const options = (...texts: string[]) => texts.map((text, i) => ({ id: "abcde"[i]!, text }));

describe("option order", () => {
  it("keeps options as written when one points at the others", () => {
    for (const last of ["All of the above", "None of the above", "Both A and B", "None of these"]) {
      const written = options("Rice", "Yam", "Maize", last);
      for (let n = 0; n < 20; n++) expect(mixOptions(written)).toEqual(written);
    }
  });

  it("mixes every other question and never changes the options themselves", () => {
    const written = options("Rice", "Yam", "Maize", "Millet");
    const mixed = mixOptions(written, () => 0);
    expect(mixed).not.toEqual(written);
    expect(new Set(mixed)).toEqual(new Set(written));
  });

  it("does not mistake ordinary words for a pointer", () => {
    expect(pointsAtOptions(["Vitamin C", "A force", "A and an arc"])).toBe(false);
  });
});
