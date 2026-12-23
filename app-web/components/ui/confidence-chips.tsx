"use client";

import { useEffect, useId, useRef } from "react";
import { CONFIDENCE_LEVELS, type Confidence } from "@/lib/domain/confidence/confidence";
import { sketchIsOpen } from "@/lib/utils/sketch-open";

interface ConfidenceChipsProps {
  /** Called with the chosen level. In practice this checks the answer; in a quiz it records the rating and moves on. */
  onChoose: (level: Confidence) => void;
  /** No answer picked yet: the chips are shown, quietly, but cannot be used. */
  waiting?: boolean;
  /** The answer is being checked: the chosen chip stays lit, the others step back. */
  pending?: boolean;
  /** The level already chosen, if any (a quiz question returned to). */
  chosen?: Confidence | null;
  /** What tapping a chip does, for screen readers: "check your answer" or "go to the next question". */
  actionLabel?: string;
  /** Keys 1, 2 and 3 choose. Only one set of chips on a page should listen. */
  keyboard?: boolean;
}

/** Fields where 1, 2 and 3 are typed as part of an answer, never taken as a rating. */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

/**
 * Guessing, Fairly sure, Very sure: one tap answers. Shared by practice, lesson checks, the mistakes notebook and
 * quizzes. The rating itself is checked again on the server; this only collects it. Put `data-conf-scope` on the
 * question's container so the keys only act on the question that has focus.
 */
export function ConfidenceChips({ onChoose, waiting = false, pending = false, chosen = null, actionLabel = "check your answer", keyboard = true }: ConfidenceChipsProps) {
  const ready = !waiting && !pending;
  const promptId = useId();
  const root = useRef<HTMLDivElement>(null);
  const choose = useRef(onChoose);
  useEffect(() => {
    choose.current = onChoose;
  });

  useEffect(() => {
    if (!keyboard || !ready) return;
    function onKey(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.repeat || isTyping(event.target) || sketchIsOpen()) return;
      // With several questions on a page (lesson checks), only the one being worked on listens.
      const scope = root.current?.closest("[data-conf-scope]");
      const active = document.activeElement;
      if (scope && active && active !== document.body && !scope.contains(active)) return;
      const level = Number(event.key);
      if (level === 1 || level === 2 || level === 3) {
        event.preventDefault();
        choose.current(level);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [keyboard, ready]);

  return (
    <div ref={root} className={`conf ${waiting ? "is-waiting" : "is-ready"} ${pending ? "is-pending" : ""}`} role="group" aria-labelledby={promptId}>
      <p className="conf__prompt" id={promptId}>
        {waiting ? "Pick an answer, then say how sure you are" : "How sure are you?"}
      </p>
      <div className="conf__chips">
        {CONFIDENCE_LEVELS.map(({ value, label }) => {
          const isChosen = chosen === value;
          return (
            <button
              key={value}
              type="button"
              className={`conf__chip ${isChosen ? "is-chosen" : ""}`}
              data-level={value}
              disabled={!ready}
              aria-pressed={isChosen}
              aria-keyshortcuts={keyboard ? String(value) : undefined}
              aria-label={`${label}, and ${actionLabel}`}
              onClick={() => onChoose(value)}
            >
              <ConfidenceMeter level={value} />
              <span className="conf__label">{label}</span>
              {keyboard && (
                <kbd className="conf__key" aria-hidden>
                  {value}
                </kbd>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Three rising bars, as many lit as the level: a picture of certainty that never relies on colour alone. */
export function ConfidenceMeter({ level }: { level: Confidence }) {
  return (
    <span className="conf-meter" data-level={level} aria-hidden>
      <i />
      <i />
      <i />
    </span>
  );
}
