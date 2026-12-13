import { describe, expect, it } from "vitest";
import { accessibilityAttributes, normaliseTextScale } from "./accessibility";
import { DEFAULT_ACCESSIBILITY } from "./types";

describe("accessibilityAttributes", () => {
  it("adds nothing for the defaults", () => {
    expect(accessibilityAttributes(DEFAULT_ACCESSIBILITY)).toEqual({});
    expect(accessibilityAttributes(undefined)).toEqual({});
  });

  it("maps each preference onto its attribute", () => {
    expect(
      accessibilityAttributes({ dyslexiaFriendlyFont: true, reducedMotion: true, highContrast: true, textScale: 1.25, readAloud: false }),
    ).toEqual({
      "data-dyslexia": "on",
      "data-contrast": "high",
      "data-motion": "reduce",
      "data-read-aloud": "off",
      style: { "--text-scale": "1.25" },
    });
  });
});

describe("normaliseTextScale", () => {
  it("snaps to an offered size and ignores junk", () => {
    expect(normaliseTextScale(1.2)).toBe(1.25);
    expect(normaliseTextScale(9)).toBe(1.5);
    expect(normaliseTextScale("nope")).toBe(1);
  });
});
