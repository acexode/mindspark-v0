"use client";

import { useEffect, useRef, type RefObject } from "react";
import { GRAPH_KEYBOARD, KEYBOARD, spell } from "@/lib/domain/calculator/keys";
import type { Action } from "@/lib/domain/calculator/machine";

const typesText = (el: Element) => el.closest("input, textarea, select, [contenteditable=true], math-field") !== null;

/** Takes a key, or leaves it to the page (false). `inside` is true when the calculator has the focus. */
export type KeyTaker = (key: string, inside: boolean) => boolean;
/** The open mode's own keys. One mode is on show at a time. */
let taker: KeyTaker | null = null;

export function useModeKeys(take: KeyTaker): void {
  const latest = useRef(take);
  latest.current = take;
  useEffect(() => {
    const mine: KeyTaker = (key, inside) => latest.current(key, inside);
    taker = mine;
    return () => {
      if (taker === mine) taker = null;
    };
  }, []);
}

/**
 * Typing goes to the open calculator without a click first, unless the student is writing somewhere. It listens before
 * the page's own shortcuts, so a 3 meant for a sum is never taken as "Very sure".
 */
export function useKeyboard(panel: RefObject<HTMLElement | null>, onEscape: () => void): void {
  const escape = useRef(onEscape);
  escape.current = onEscape;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target instanceof Element ? e.target : document.body;
      const inside = panel.current?.contains(el) ?? false;
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]")) return;
      const taken = () => {
        e.preventDefault();
        e.stopImmediatePropagation();
      };
      if (inside && e.key === "Escape") {
        escape.current();
        return taken();
      }
      if (typesText(el)) return;
      // Enter on a button presses that button.
      if (e.key === "Enter" && el.closest("button, a, [role=radio], summary")) return;
      if (taker?.(e.key, inside)) taken();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [panel]);
}

/**
 * The keys of a line that is typed like a sum. Letters (sin, log, pi) and arrows work once the calculator has the
 * focus: elsewhere A to D answer a question. On a graph x, y and the signs < > = are typed, and Enter draws.
 */
export function useSumKeys(act: (action: Action) => void, onEquals: () => void, graph = false): void {
  const word = useRef("");
  useModeKeys((key, inside) => {
    if (inside && /^[a-z]$/i.test(key) && !(key.toLowerCase() === "x" || (graph && key.toLowerCase() === "y"))) {
      const r = spell(word.current, key.toLowerCase());
      word.current = r.word;
      if (r.types) act({ do: "type", tokens: r.types });
      return true;
    }
    if (/^[xy]$/i.test(key) && !inside) return false;
    const types = (graph && GRAPH_KEYBOARD[key.toLowerCase()]) || KEYBOARD[key.toLowerCase()];
    if (types) act({ do: "type", tokens: types });
    else if (key === "=" || key === "Enter") onEquals();
    else if (key === "Backspace") act({ do: "back" });
    else if (!inside) return false;
    else if (key === "Delete") act({ do: "clear" });
    else if (key === "ArrowLeft") act({ do: "move", to: "left" });
    else if (key === "ArrowRight") act({ do: "move", to: "right" });
    else if (key === "Home") act({ do: "move", to: 0 });
    else if (key === "End") act({ do: "move", to: Infinity });
    else return false;
    word.current = "";
    return true;
  });
}
