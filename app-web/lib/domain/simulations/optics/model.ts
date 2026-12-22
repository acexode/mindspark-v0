import { roundTo, seededUniform } from "../random";

/**
 * The optical bench: a lit object, a converging lens or a concave mirror, and a screen the student moves until the
 * image is sharp. Both obey 1/u + 1/v = 1/f with real distances positive, so one model serves both.
 *
 * Nothing here adds noise: the student's own judgement of "sharp" is the measuring error, as it is on a real bench.
 * Away from the image the light from each point of the object makes a disc on the screen, and the eye accepts a small
 * disc as a point, so there is a short range of screen positions where the image looks sharp.
 */

export interface OpticsBench {
  element: "lens" | "mirror";
  /** Focal length, cm: the unknown. */
  focal: number;
  /** Width of the lens or mirror, cm. */
  aperture: number;
  /** Height of the lit object, cm. */
  object: number;
}

/** Where the sharp image falls, cm from the lens or mirror, or null when it is not real (u ≤ f). */
export function imageDistance(u: number, f: number): number | null {
  return u > f && f > 0 ? (u * f) / (u - f) : null;
}

export function magnification(u: number, v: number): number {
  return u > 0 ? v / u : 0;
}

/** Diameter of the disc one point of the object makes on a screen at `screen`, cm, by similar triangles. */
export function blurDisc(u: number, screen: number, bench: Pick<OpticsBench, "focal" | "aperture">): number {
  const v = imageDistance(u, bench.focal);
  // With no real image the light still spreads as if from a point behind: 1/v is negative.
  const inverse = v === null ? 1 / bench.focal - 1 / u : 1 / v;
  return bench.aperture * Math.abs(1 - screen * inverse);
}

/** A disc up to this wide (cm) still looks like a point from where the student stands. */
export const SHARP_DISC = 0.06;

export type Sharpness = "sharp" | "nearly" | "blurred" | "lost";

export function sharpness(disc: number): Sharpness {
  if (disc <= SHARP_DISC) return "sharp";
  if (disc <= SHARP_DISC * 2.5) return "nearly";
  return disc <= 1 ? "blurred" : "lost";
}

export function drawFocal(range: { min: number; max: number }, seed: number): number {
  return roundTo(range.min + seededUniform(seed, "focal") * (range.max - range.min), 1);
}

/** f from the intercept of 1/v against 1/u, which is 1/f. */
export function focalFromIntercept(intercept: number): number | null {
  return intercept > 0 ? 1 / intercept : null;
}
