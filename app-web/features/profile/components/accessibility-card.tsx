"use client";

import { useState, useTransition } from "react";
import { saveAccessibility } from "@/features/profile/server/accessibility-actions";
import { TEXT_SCALES, normalisePreferences } from "@/lib/domain/student/accessibility";
import type { AccessibilityPreferences } from "@/lib/domain/student/types";

type BooleanKey = "dyslexiaFriendlyFont" | "highContrast" | "reducedMotion" | "readAloud";

const SWITCHES: { key: BooleanKey; label: string; hint: string }[] = [
  { key: "dyslexiaFriendlyFont", label: "Dyslexia-friendly font", hint: "Wider letter and word spacing, and a steadier line height." },
  { key: "highContrast", label: "High contrast", hint: "Black text on white, thicker outlines, a yellow focus ring." },
  { key: "reducedMotion", label: "Reduce motion", hint: "No animation, and celebrations show as a still." },
  { key: "readAloud", label: "Read aloud", hint: "A Listen button on lessons, using this computer's own voices. Works offline; Alt+R starts and pauses." },
];

/** Applies to <html> through the root layout, so a change is saved to the profile and shown on every page. */
export function AccessibilityCard({ initial }: { initial: AccessibilityPreferences }) {
  // Normalised so a profile saved before a setting existed shows that setting's default.
  const [prefs, setPrefs] = useState(() => normalisePreferences(initial));
  const [pending, startTransition] = useTransition();
  const [saved, setSaved] = useState(false);

  function update(next: AccessibilityPreferences) {
    setPrefs(next);
    setSaved(false);
    startTransition(async () => {
      const result = await saveAccessibility(next);
      setSaved(result.ok);
    });
  }

  return (
    <section className="card card--padded accessibility-card" aria-labelledby="a11y-title">
      <div>
        <h2 id="a11y-title" className="heading-4">
          Accessibility
        </h2>
        <p className="text-sm text-muted">Changes apply everywhere, straight away, and are saved to your profile.</p>
      </div>

      <div className="a11y-layout">
        <div>
          {SWITCHES.map(({ key, label, hint }) => (
            <button
              key={key}
              type="button"
              role="switch"
              aria-checked={prefs[key]}
              className="switch-row"
              onClick={() => update({ ...prefs, [key]: !prefs[key] })}
            >
              <span>
                <strong>{label}</strong>
                <small>{hint}</small>
              </span>
              <span className="switch" aria-hidden />
              <span className="switch-row__state" aria-hidden>
                {prefs[key] ? "On" : "Off"}
              </span>
            </button>
          ))}

          <div className="a11y-scale" role="radiogroup" aria-label="Text size">
            <strong>Text size</strong>
            <div className="segmented">
              {TEXT_SCALES.map((scale) => (
                <button
                  key={scale}
                  type="button"
                  role="radio"
                  aria-checked={prefs.textScale === scale}
                  className="segmented__btn"
                  onClick={() => update({ ...prefs, textScale: scale })}
                >
                  {Math.round(scale * 100)}%
                </button>
              ))}
            </div>
          </div>
          <p className="a11y-status" role="status">
            {pending ? "Saving…" : saved ? "Saved." : ""}
          </p>
        </div>

        <div
          className="a11y-preview"
          data-dyslexia={prefs.dyslexiaFriendlyFont ? "on" : undefined}
          data-contrast={prefs.highContrast ? "high" : undefined}
          style={{ fontSize: `${16 * prefs.textScale}px` }}
        >
          <span className="eyebrow">Preview</span>
          <p className="a11y-preview__text">
            A cell is the basic unit of life. Plant cells have a cellulose wall that keeps their shape, while animal cells do not.
          </p>
        </div>
      </div>
    </section>
  );
}
