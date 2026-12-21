"use client";

import { useState, useTransition } from "react";
import { saveAskConfidence } from "@/features/profile/server/learning-actions";

/** Learning settings: how the app asks, as opposed to how it looks. One switch for now. */
export function LearningCard({ askConfidence }: { askConfidence: boolean }) {
  const [on, setOn] = useState(askConfidence);
  const [pending, startTransition] = useTransition();
  const [saved, setSaved] = useState(false);

  function toggle() {
    const next = !on;
    setOn(next);
    setSaved(false);
    startTransition(async () => {
      const result = await saveAskConfidence(next);
      if (!result.ok) setOn(!next);
      setSaved(result.ok);
    });
  }

  return (
    <section className="card card--padded learning-card" aria-labelledby="learning-title">
      <div>
        <h2 id="learning-title" className="heading-4">
          Learning
        </h2>
        <p className="text-sm text-muted">How Mindspark checks what you really know.</p>
      </div>
      <button type="button" role="switch" aria-checked={on} className="switch-row" onClick={toggle}>
        <span>
          <strong>Ask how sure I am</strong>
          <small>
            On some questions, tap Guessing, Fairly sure or Very sure to answer. A lucky guess then counts for less, and you
            learn how far to trust your own certainty.
          </small>
        </span>
        <span className="switch" aria-hidden />
        <span className="switch-row__state" aria-hidden>
          {on ? "On" : "Off"}
        </span>
      </button>
      <p className="a11y-status" role="status">
        {pending ? "Saving…" : saved ? "Saved." : ""}
      </p>
    </section>
  );
}
