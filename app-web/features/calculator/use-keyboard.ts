"use client";

import { useEffect, type RefObject } from "react";
import { KEYBOARD, spell } from "@/lib/domain/calculator/keys";
import { act, closeCalculator } from "./store";

const typesText = (el: Element) => el.closest("input, textarea, select, [contenteditable=true], math-field") !== null;

/**
 * Typing goes to the open calculator without a click first, unless the student is writing somewhere. It listens before
 * the page's own shortcuts, so a 3 meant for a sum is never taken as "Very sure". Letters (sin, log, pi) and arrows
 * work once the calculator has the focus: elsewhere A to D answer a question.
 */
export function useKeyboard(panel: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    let word = "";
    const onKey = (e: KeyboardEvent) => {
      const el = e.target instanceof Element ? e.target : document.body;
      const inside = panel.current?.contains(el) ?? false;
      if (e.ctrlKey || e.metaKey || e.altKey || typesText(el) || document.querySelector("dialog[open]")) return;
      const onButton = el.closest("button, a, [role=radio], summary") !== null;
      const taken = () => {
        e.preventDefault();
        e.stopImmediatePropagation();
      };

      if (inside && /^[a-z]$/i.test(e.key) && e.key.toLowerCase() !== "x") {
        const r = spell(word, e.key.toLowerCase());
        word = r.word;
        if (r.types) act({ do: "type", tokens: r.types });
        return taken();
      }
      const letter = e.key === "x" && !inside;
      const types = letter ? undefined : KEYBOARD[e.key];
      if (types) {
        word = "";
        act({ do: "type", tokens: types });
        return taken();
      }
      if (e.key === "=" || (e.key === "Enter" && !onButton)) act({ do: "equals" });
      else if (e.key === "Backspace") act({ do: "back" });
      else if (inside && e.key === "Delete") act({ do: "clear" });
      else if (inside && e.key === "ArrowLeft") act({ do: "move", to: "left" });
      else if (inside && e.key === "ArrowRight") act({ do: "move", to: "right" });
      else if (inside && e.key === "Home") act({ do: "move", to: 0 });
      else if (inside && e.key === "End") act({ do: "move", to: Infinity });
      else if (inside && e.key === "Escape") closeCalculator();
      else return;
      word = "";
      taken();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [panel]);
}
