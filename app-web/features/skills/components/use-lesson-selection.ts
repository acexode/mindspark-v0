"use client";

import { useEffect, useState, type RefObject } from "react";
import { cleanSelection, type SelectionInput } from "@/lib/domain/skills/selection";

export interface LessonSelection extends SelectionInput {
  rect: { top: number; bottom: number; left: number; right: number };
}

const MIN_CHARS = 3;

/** Indexes of the lesson blocks (`data-speak-block`) a range touches. */
function blockIndexes(range: Range, container: HTMLElement): number[] {
  return [...container.querySelectorAll<HTMLElement>("[data-speak-block]")]
    .filter((el) => range.intersectsNode(el))
    .map((el) => Number(el.dataset.speakBlock))
    .filter((n) => Number.isInteger(n));
}

/**
 * The text the student has highlighted inside the lesson, with the blocks it
 * spans and where it sits on screen. Waits a moment after the selection stops
 * changing (longer on touch, where the handles are still being dragged), and
 * ignores selections in form fields and outside the lesson.
 */
export function useLessonSelection(containerRef: RefObject<HTMLElement | null>, coarse: boolean): [LessonSelection | null, () => void] {
  const [selection, setSelection] = useState<LessonSelection | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = () => {
      const current = document.getSelection();
      const container = containerRef.current;
      if (!current || current.isCollapsed || current.rangeCount === 0 || !container) return setSelection(null);
      const range = current.getRangeAt(0);
      if (!container.contains(range.commonAncestorContainer)) return setSelection(null);
      const anchor = range.commonAncestorContainer instanceof Element ? range.commonAncestorContainer : range.commonAncestorContainer.parentElement;
      if (anchor?.closest("input, textarea, [contenteditable='true'], .lesson-check")) return setSelection(null);
      const text = cleanSelection(current.toString());
      if (text.length < MIN_CHARS) return setSelection(null);
      const box = range.getBoundingClientRect();
      setSelection({ text, blocks: blockIndexes(range, container), rect: { top: box.top, bottom: box.bottom, left: box.left, right: box.right } });
    };
    const onChange = () => {
      clearTimeout(timer);
      timer = setTimeout(read, coarse ? 450 : 140);
    };
    const onMove = () => {
      clearTimeout(timer);
      read();
    };
    document.addEventListener("selectionchange", onChange);
    window.addEventListener("scroll", onMove, { passive: true, capture: true });
    window.addEventListener("resize", onMove);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("selectionchange", onChange);
      window.removeEventListener("scroll", onMove, { capture: true });
      window.removeEventListener("resize", onMove);
    };
  }, [containerRef, coarse]);

  const clear = () => {
    document.getSelection()?.removeAllRanges();
    setSelection(null);
  };
  return [selection, clear];
}
