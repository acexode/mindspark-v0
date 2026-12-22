import { describe, expect, it } from "vitest";
import { checkOpticsRow, imageTolerance } from "./check";
import { blurDisc, drawFocal, focalFromIntercept, imageDistance, magnification, sharpness, type OpticsBench } from "./model";

const lens: OpticsBench = { element: "lens", focal: 15, aperture: 4, object: 2 };

describe("optical bench", () => {
  it.each([[30, 30, 1], [20, 60, 3], [45, 22.5, 0.5], [60, 20, 1 / 3]])("u = %s cm gives v = %s cm with f = 15 cm", (u, v, m) => {
    expect(imageDistance(u, 15)).toBeCloseTo(v, 9);
    expect(magnification(u, v)).toBeCloseTo(m, 9);
  });

  it("gives no real image at or inside the focus", () => {
    expect(imageDistance(15, 15)).toBeNull();
    expect(imageDistance(10, 15)).toBeNull();
    expect(blurDisc(10, 30, lens)).toBeGreaterThan(lens.aperture);
  });

  it("is sharp at the image, looks sharp close to it, and blurs by similar triangles", () => {
    expect(blurDisc(30, 30, lens)).toBeCloseTo(0, 9);
    expect(blurDisc(30, 33, lens)).toBeCloseTo(0.4, 9);
    expect(sharpness(blurDisc(30, 30.4, lens))).toBe("sharp");
    expect(sharpness(blurDisc(30, 31, lens))).toBe("nearly");
    expect(sharpness(blurDisc(30, 34, lens))).toBe("blurred");
    expect(imageTolerance(30, lens)).toBeGreaterThan(0.45);
  });

  it("gets f back from the intercept, and draws it from the seed", () => {
    expect(focalFromIntercept(1 / 15)).toBeCloseTo(15, 9);
    expect(focalFromIntercept(0)).toBeNull();
    expect(drawFocal({ min: 13, max: 17 }, 4)).toBe(drawFocal({ min: 13, max: 17 }, 4));
  });

  it("says which way to move the screen, but never how far", () => {
    const range = { min: 20, max: 50, step: 1, start: 40 };
    const row = { u: 30, v: 33, inverseU: 0.0333, inverseV: 0.0303, magnification: 1.1 };
    const cells = checkOpticsRow(lens, range, row, { u: 1, v: 1, inverseU: 4, inverseV: 4, magnification: 2 });
    expect(cells.v.reason).toMatch(/nearer/);
    expect(cells.v.reason).not.toMatch(/\d/);
    expect(cells.inverseU.ok && cells.inverseV.ok && cells.magnification.ok).toBe(true);
  });
});
