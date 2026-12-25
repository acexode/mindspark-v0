"use client";

import { useEffect } from "react";

/** What can hold a formula wider than its place. The fade at the edge is CSS alone (src/formulas.css). */
const SCROLLERS = ".math-block, .mw-line__math, .we-option__math, .hw-example__math";
/** A formula inside a sentence wraps between its terms, so only a long one can have a piece wider than the line. */
const LONG_ENOUGH = 24;
const LABEL = "Long formula. Slides sideways.";

/**
 * Makes a formula that slides sideways reachable from the keyboard (arrow keys then move it), and lets one inside a
 * sentence slide when a piece of it is wider than the line. One of these serves every page: formulas are drawn as HTML
 * by server and client components alike, and most of them fit and are left alone.
 */
export function FormulaScroll() {
  useEffect(() => {
    const seen = new WeakSet<Element>();
    let judged = new WeakSet<Element>();
    const sizes = new ResizeObserver((entries) => entries.forEach((e) => check(e.target as HTMLElement)));
    let timer: ReturnType<typeof setTimeout> | undefined;

    const scan = () => {
      timer = undefined;
      for (const el of document.querySelectorAll<HTMLElement>(SCROLLERS)) {
        if (seen.has(el)) check(el);
        else {
          seen.add(el);
          sizes.observe(el);
        }
      }
      markWide(judged);
    };
    const soon = (wait: number) => {
      timer ??= setTimeout(scan, wait);
    };
    const onResize = () => {
      judged = new WeakSet();
      soon(150);
    };

    const changes = new MutationObserver(() => soon(120));
    changes.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("resize", onResize);
    // A formula drawn before its letters arrived grows when they do, without its place changing size: nothing above would notice.
    document.fonts?.addEventListener("loadingdone", onResize);
    soon(60);
    return () => {
      clearTimeout(timer);
      changes.disconnect();
      sizes.disconnect();
      window.removeEventListener("resize", onResize);
      document.fonts?.removeEventListener("loadingdone", onResize);
    };
  }, []);
  return null;
}

/** Marks a scroller that has more to show, and unmarks it when it fits again. */
function check(el: HTMLElement) {
  const isLong = el.scrollWidth > el.clientWidth + 1;
  if (isLong === el.hasAttribute("data-scrolls")) return;
  if (!isLong) {
    el.removeEventListener("scroll", onScroll);
    for (const name of ["data-scrolls", "tabindex", "role", "aria-label"]) el.removeAttribute(name);
    return;
  }
  place(el);
  el.addEventListener("scroll", onScroll, { passive: true });
  // A choice made of maths is already a stop for the keyboard; a second one inside it would be lost on everyone.
  if (el.closest("button, a, label, [aria-hidden='true']")) return;
  el.tabIndex = 0;
  el.setAttribute("role", "group");
  el.setAttribute("aria-label", LABEL);
}

const onScroll = (event: Event) => place(event.currentTarget as HTMLElement);

/** Where the formula is, for browsers whose CSS cannot follow its scrolling. */
function place(el: HTMLElement) {
  const left = el.scrollLeft > 2;
  const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
  el.dataset.scrolls = left && right ? "middle" : left ? "end" : "start";
}

/** Formulas inside sentences: those with a piece wider than the text around them slide on their own line. */
function markWide(judged: WeakSet<Element>) {
  const long = [...document.querySelectorAll<HTMLElement>("[data-tex]:not(.math-block)")].filter((el) => (el.dataset.tex?.length ?? 0) > LONG_ENOUGH && !judged.has(el) && !el.closest(SCROLLERS));
  for (const el of long) judged.add(el);
  for (const el of long) el.removeAttribute("data-wide");
  const wide = long.filter((el) => {
    const widest = Math.max(0, ...[...el.querySelectorAll<HTMLElement>(":scope > .katex > .katex-html > .base")].map((b) => b.getBoundingClientRect().width));
    return widest > 0 && widest > roomFor(el) + 1;
  });
  for (const el of wide) el.dataset.wide = "";
  for (const el of long) check(el);
}

/** The width of the block of text the formula sits in. */
function roomFor(el: HTMLElement): number {
  let box = el.parentElement;
  while (box && getComputedStyle(box).display.startsWith("inline")) box = box.parentElement;
  if (!box) return Infinity;
  const style = getComputedStyle(box);
  return box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
}
