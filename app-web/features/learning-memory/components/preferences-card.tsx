"use client";

import { useState, useTransition } from "react";
import { saveMemoryPreferences } from "@/features/learning-memory/server/actions";
import type { ExplanationStyle, MemoryPreferences, Pace } from "@/lib/domain/learning-memory/types";

const STYLES: Array<{ value: ExplanationStyle | null; label: string }> = [
  { value: null, label: "No preference" },
  { value: "short", label: "Short" },
  { value: "step-by-step", label: "Step by step" },
  { value: "examples-first", label: "Example first" },
];
const PACES: Array<{ value: Pace | null; label: string }> = [
  { value: null, label: "No preference" },
  { value: "slow", label: "Slow and steady" },
];

const STYLE_HINT: Record<ExplanationStyle, string> = {
  short: "The tutor keeps answers brief and to the point.",
  "step-by-step": "The tutor shows each step of the working.",
  "examples-first": "The tutor starts with an example, then the rule.",
};

function Choice<T extends string>({ label, options, value, onChange }: { label: string; options: Array<{ value: T | null; label: string }>; value: T | null; onChange: (v: T | null) => void }) {
  return (
    <div className="mem-pref" role="radiogroup" aria-label={label}>
      <strong>{label}</strong>
      <div className="segmented mem-segmented">
        {options.map((o) => (
          <button key={o.label} type="button" role="radio" aria-checked={value === o.value} className="segmented__btn" onClick={() => onChange(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** How the student likes things explained. Set by them only; the tutor reads it with the rest of memory. */
export function PreferencesCard({ initial }: { initial: MemoryPreferences }) {
  const [prefs, setPrefs] = useState({ explanationStyle: initial.explanationStyle ?? null, pace: initial.pace ?? null });
  const [status, setStatus] = useState("");
  const [pending, startTransition] = useTransition();

  function save(next: typeof prefs) {
    const previous = prefs;
    setPrefs(next);
    setStatus("");
    startTransition(async () => {
      const result = await saveMemoryPreferences(next);
      if (result.ok) setStatus("Saved.");
      else {
        setPrefs(previous);
        setStatus(result.error);
      }
    });
  }

  return (
    <section className="mem-card" aria-labelledby="mem-prefs">
      <header className="mem-card__head">
        <h2 id="mem-prefs">How you like to learn</h2>
        <p>{prefs.explanationStyle ? STYLE_HINT[prefs.explanationStyle] : "Tell the tutor how explanations work best for you."}</p>
      </header>
      <div className="mem-prefs">
        <Choice label="Explanations" options={STYLES} value={prefs.explanationStyle} onChange={(v) => save({ ...prefs, explanationStyle: v })} />
        <Choice label="Pace" options={PACES} value={prefs.pace} onChange={(v) => save({ ...prefs, pace: v })} />
      </div>
      <p className="mem-status" role="status">
        {pending ? "Saving…" : status}
      </p>
    </section>
  );
}
