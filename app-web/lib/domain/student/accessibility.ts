import type { AccessibilityPreferences } from "./types";

/** The text sizes the profile offers. Rem-based, so every layout scales with it. */
export const TEXT_SCALES = [0.85, 1, 1.125, 1.25, 1.5] as const;

export function normaliseTextScale(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 1;
  // Snap to the nearest offered size rather than trusting an arbitrary number from the client.
  return TEXT_SCALES.reduce((best, scale) => (Math.abs(scale - n) < Math.abs(best - n) ? scale : best), TEXT_SCALES[1]);
}

export function normalisePreferences(input: Partial<AccessibilityPreferences> | undefined): AccessibilityPreferences {
  return {
    dyslexiaFriendlyFont: input?.dyslexiaFriendlyFont === true,
    reducedMotion: input?.reducedMotion === true,
    highContrast: input?.highContrast === true,
    textScale: normaliseTextScale(input?.textScale),
  };
}

export interface AccessibilityAttributes {
  "data-dyslexia"?: "on";
  "data-contrast"?: "high";
  "data-motion"?: "reduce";
  style?: Record<string, string>;
}

/** Attributes for <html>: tokens.css reads these to switch the font, contrast, motion and scale. */
export function accessibilityAttributes(prefs: AccessibilityPreferences | undefined): AccessibilityAttributes {
  const p = normalisePreferences(prefs);
  const attrs: AccessibilityAttributes = {};
  if (p.dyslexiaFriendlyFont) attrs["data-dyslexia"] = "on";
  if (p.highContrast) attrs["data-contrast"] = "high";
  if (p.reducedMotion) attrs["data-motion"] = "reduce";
  if (p.textScale !== 1) attrs.style = { "--text-scale": String(p.textScale) };
  return attrs;
}
