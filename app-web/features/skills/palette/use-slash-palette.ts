"use client";

import { useMemo, useState, type KeyboardEvent } from "react";
import { filterPalette, flattenGroups, slashQuery, type PaletteEntry, type PaletteGroup, type PaletteMatch } from "@/lib/domain/skills/palette";

export interface SlashPalette {
  open: boolean;
  query: string;
  groups: PaletteGroup[];
  flat: PaletteMatch[];
  activeIndex: number;
  setActiveIndex: (index: number) => void;
  /** Handles arrows, Enter, Tab and Escape while open; returns true when the key was used. */
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => boolean;
}

/**
 * The palette's state, driven by what is in the composer: it opens while the
 * text is a bare "/command" being typed, and shuts once a space follows or the
 * student presses Escape (until they change the text).
 */
export function useSlashPalette(
  input: string,
  entries: readonly PaletteEntry[],
  onChoose: (match: PaletteMatch, how: "run" | "insert") => void,
): SlashPalette {
  const query = slashQuery(input);
  const [dismissedFor, setDismissedFor] = useState<string | null>(null);
  const [active, setActive] = useState<{ query: string | null; index: number }>({ query: null, index: 0 });
  const groups = useMemo(() => (query === null ? [] : filterPalette(entries, query)), [entries, query]);
  const flat = useMemo(() => flattenGroups(groups), [groups]);
  const open = query !== null && entries.length > 0 && dismissedFor !== input;
  // The highlight goes back to the best match whenever the query changes.
  const activeIndex = active.query === query ? Math.min(active.index, Math.max(flat.length - 1, 0)) : 0;
  const setActiveIndex = (index: number) => setActive({ query, index });

  function onKeyDown(event: KeyboardEvent<HTMLElement>): boolean {
    if (!open) return false;
    const count = flat.length;
    switch (event.key) {
      case "ArrowDown":
        if (count) setActiveIndex((activeIndex + 1) % count);
        break;
      case "ArrowUp":
        if (count) setActiveIndex((activeIndex - 1 + count) % count);
        break;
      case "Home":
        setActiveIndex(0);
        break;
      case "End":
        setActiveIndex(Math.max(count - 1, 0));
        break;
      case "Enter":
        if (event.shiftKey) return false;
        if (count) onChoose(flat[activeIndex], "run");
        else setDismissedFor(input);
        break;
      case "Tab":
        if (event.shiftKey || !count) return false;
        onChoose(flat[activeIndex], "insert");
        break;
      case "Escape":
        setDismissedFor(input);
        break;
      default:
        return false;
    }
    event.preventDefault();
    event.stopPropagation();
    return true;
  }

  return { open, query: query ?? "", groups, flat, activeIndex, setActiveIndex, onKeyDown };
}
