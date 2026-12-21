"use client";

import { useEffect, useState, type RefObject } from "react";
import { cleanSelection, type SelectionInput } from "@/lib/domain/skills/selection";

export interface LessonSelection extends SelectionInput {
  rect: { top: number; bottom: number; left: number; right: number };
}

const MIN_CHARS = 3;

/**
 * The selected text with maths as its LaTeX source (`$x^2$`, from the
 * `data-tex` MathText puts on each formula), not KaTeX's glyph soup, so the
 * server can find it in the lesson and the quote reads properly. A formula
 * only partly selected still counts whole: its clone keeps the attribute.
 */
function selectedText(range: Range): string {
  const fragment = range.cloneContents();
  const outer = [...fragment.querySelectorAll<HTMLElement>("[data-tex]")].filter((el) => !el.parentElement?.closest("[data-tex]"));
  for (const math of outer) math.replaceWith(`$${math.dataset.tex ?? ""}$`);
  // A selection that starts and ends inside one formula clones none of its wrapper.
  const inside = range.commonAncestorContainer instanceof Element ? range.commonAncestorContainer : range.commonAncestorContainer.parentElement;
  const formula = inside?.closest<HTMLElement>("[data-tex]");
  if (formula) return `$${formula.dataset.tex ?? ""}$`;
  return fragment.textContent ?? "";
}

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
      const text = cleanSelection(selectedText(range));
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
