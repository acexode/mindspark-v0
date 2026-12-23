"use client";

import { Calculator } from "@phosphor-icons/react";
import type { MouseEvent } from "react";
import { closeCalculator, openCalculator, useDesk } from "../store";

const PHONE = "(max-width: 759px)";

/** On a phone the calculator takes the lower part of the screen, so the question moves up to stay readable. */
function showQuestion(button: HTMLElement): void {
  if (!window.matchMedia(PHONE).matches) return;
  const question = button.closest(".question-card, article, li, section");
  // After the page has been given the extra room at its foot.
  window.setTimeout(() => question?.scrollIntoView({ block: "start" }), 120);
}

/** Opens the calculator beside the question. It stays open, with its sums, as the student moves on. On an exam paper (`exam`) it has only the modes the exam allows. */
export function CalculatorButton({ note, exam, className = "cal-open" }: { note?: string; exam?: boolean; className?: string }) {
  const { open } = useDesk();
  const toggle = (event: MouseEvent<HTMLButtonElement>) => {
    if (open) return closeCalculator();
    openCalculator({ note, exam });
    showQuestion(event.currentTarget);
  };
  return (
    <button type="button" className={className} aria-expanded={open} onClick={toggle}>
      <Calculator size={18} aria-hidden /> {open ? "Put the calculator away" : "Calculator"}
    </button>
  );
}
