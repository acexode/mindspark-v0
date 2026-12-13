import { READABLE_PARTS, type SpeechSegment, type SpeechTarget } from "@/lib/domain/read-aloud/lesson";

/**
 * Finds the element a segment was read from and marks it: `data-reading` on the element (a soft wash, see
 * read-aloud.css) and, where the browser supports the CSS Custom Highlight API, the sentence itself.
 * Nothing is inserted into the lesson's markup, so React's tree is never disturbed.
 */
const HIGHLIGHT = "read-aloud";
let current: HTMLElement | null = null;

export function resolveTarget(target: SpeechTarget): HTMLElement | null {
  if (target.scope === "title") return document.querySelector<HTMLElement>(".lesson-header h1");
  const root = document.querySelector<HTMLElement>(`[data-speak-block="${target.block}"]`);
  if (!root) return null;
  if (target.selector) return root.querySelector<HTMLElement>(target.selector);
  if (target.part === undefined) return firstElement(root);
  return readableParts(root)[target.part] ?? firstElement(root);
}

/** Readable elements inside a block, outermost only (a list item's inner maths is part of the item). */
function readableParts(root: HTMLElement): HTMLElement[] {
  const all = Array.from(root.querySelectorAll<HTMLElement>(READABLE_PARTS));
  return all.filter((el) => {
    for (let parent = el.parentElement; parent && parent !== root; parent = parent.parentElement) {
      if (parent.matches(READABLE_PARTS)) return false;
    }
    return true;
  });
}

/** The block wrapper is `display: contents`, so it has no box of its own to mark. */
function firstElement(root: HTMLElement): HTMLElement | null {
  return root.firstElementChild instanceof HTMLElement ? root.firstElementChild : null;
}

export function showSegment(segment: SpeechSegment | null, { reduceMotion }: { reduceMotion: boolean }): void {
  const element = segment ? resolveTarget(segment.target) : null;
  if (current !== element) {
    current?.removeAttribute("data-reading");
    element?.setAttribute("data-reading", "");
    current = element;
  }
  markSentence(element, segment?.mark);
  if (element) followAlong(element, reduceMotion);
}

export function clearHighlight(): void {
  current?.removeAttribute("data-reading");
  current = null;
  markSentence(null);
}

function markSentence(element: HTMLElement | null, mark?: string): void {
  if (typeof CSS === "undefined" || !("highlights" in CSS) || typeof Highlight === "undefined") return;
  const range = element && mark ? findText(element, mark) : null;
  if (range) CSS.highlights.set(HIGHLIGHT, new Highlight(range));
  else CSS.highlights.delete(HIGHLIGHT);
}

/** A Range over `text` inside `element`, spanning however many text nodes emphasis split it into. */
function findText(element: HTMLElement, text: string): Range | null {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  let full = "";
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    nodes.push(node as Text);
    full += node.textContent ?? "";
  }
  const start = full.indexOf(text);
  if (start < 0) return null;
  const end = start + text.length;
  const range = document.createRange();
  let offset = 0;
  for (const node of nodes) {
    const length = node.length;
    if (start >= offset && start <= offset + length) range.setStart(node, start - offset);
    if (end >= offset && end <= offset + length) {
      range.setEnd(node, end - offset);
      return range;
    }
    offset += length;
  }
  return null;
}

/** Scrolls only when the sentence leaves the comfortable band between the reading bar and the dock. */
function followAlong(element: HTMLElement, reduceMotion: boolean): void {
  const rect = element.getBoundingClientRect();
  const top = 72;
  const bottom = window.innerHeight - 140;
  if (rect.top >= top && rect.bottom <= bottom) return;
  if (rect.height > bottom - top && rect.top < top + 40 && rect.top >= top - 4) return;
  element.scrollIntoView({ block: "center", behavior: reduceMotion ? "auto" : "smooth" });
}

/** The first segment that is on screen, so pressing Listen halfway down reads from where the student is. */
export function firstVisibleSegment(segments: SpeechSegment[]): number {
  if (window.scrollY < 120) return 0;
  const index = segments.findIndex((segment) => {
    const rect = resolveTarget(segment.target)?.getBoundingClientRect();
    return rect ? rect.top >= 64 && rect.top < window.innerHeight : false;
  });
  return Math.max(0, index);
}
