import type { RevisionSection } from "@/lib/content/revision-schema";
import { stripMaths } from "./columns";

/*
 * Heights on paper, in CSS pixels, for the print layout in src/revision.css. Fitted to every card measured in print:
 * all but tables come within about a tenth of their estimate, and `lastPageBreak` acts only when MARGIN either way
 * would change nothing. If the print styles change, measure again.
 */
const PAGE = 1024;
/** The card's title on the first page. */
const TITLE = 146;
/** The list of lessons under the last section. */
const FOOT = 52;
const GAP = 15;
const MARGIN = 1.05;

/** The section's frame and heading, then so much for each point or row, and for each line of its text. */
const FIT = {
  definitions: { frame: 43, each: 31, line: 17, letters: 56 },
  facts: { frame: 37, each: 14, line: 14.3, letters: 52 },
  tips: { frame: 39, each: 16, line: 13.3, letters: 52 },
  formulas: { frame: 25, each: 67, line: 20, letters: 52 },
  table: { frame: 85, each: 17.5, line: 14.2, letters: 46 },
} as const;
const DIAGRAM = 270;

function height(section: RevisionSection): number {
  if (section.kind === "diagram") return DIAGRAM + GAP;
  const { frame, each, line, letters } = FIT[section.kind];
  const lines = (text: string, room: number) => Math.max(1, Math.ceil(stripMaths(text).length / room));
  const counts =
    section.kind === "table"
      ? section.rows.map((row) => Math.max(...row.map((cell) => lines(cell, letters / row.length))))
      : section.kind === "formulas"
        ? section.items.map((item) => (item.note ? lines(item.note, letters) : 0))
        : section.items.map((item) => lines(item.text, letters));
  return frame + counts.length * each + counts.reduce((a, b) => a + b, 0) * line + GAP;
}

/**
 * For a card that runs on to another sheet: which section should start the second column of its last page, so that page
 * is not one long column beside an empty one. Browsers fill printed columns in order and only even them out on a page
 * by itself. Null when the card fits one page, or when the estimate is too close to be sure the last page has room.
 */
export function lastPageBreak(sections: RevisionSection[]): number | null {
  const heights = sections.map(height);
  const start = lastPageStart(heights);
  // Only when the last page starts at the same section however far out the estimates are. Otherwise a break could
  // land a page early and push the rest on to one more sheet.
  const sure = [1 / MARGIN, MARGIN].every((m) => lastPageStart(heights.map((h) => h * m)) === start);
  if (start === 0 || !sure || sections.length - start < 2) return null;

  const sum = (from: number, to: number) => heights.slice(from, to).reduce((a, b) => a + b, 0);
  let best: number | null = null;
  let gap = Infinity;
  for (let at = start + 1; at < sections.length; at++) {
    const left = sum(start, at);
    const right = sum(at, sections.length) + FOOT;
    const safe = Math.max(left, right) * MARGIN <= PAGE;
    if (safe && Math.abs(left - right) < gap) {
      best = at;
      gap = Math.abs(left - right);
    }
  }
  return best;
}

/**
 * A section about as tall as the first page's columns, or taller. Kept whole it would leave that page half empty, so it
 * alone may run on to the next column, between two of its points.
 */
export const runsOver = (section: RevisionSection) => height(section) * MARGIN > PAGE - TITLE;

/** Where the last page begins when sections fill the columns in order; 0 for a card of one page. */
function lastPageStart(heights: readonly number[]): number {
  let start = 0;
  for (let room = PAGE - TITLE; ; room = PAGE) {
    const end = pageEnd(heights, start, room);
    if (end >= heights.length) return start;
    start = end;
  }
}

/** The first section that does not fit on a page of two columns starting with `from`. A section never splits. */
function pageEnd(heights: readonly number[], from: number, room: number): number {
  let at = from;
  for (let column = 0; column < 2; column++) {
    let used = 0;
    while (at < heights.length && (used === 0 || used + heights[at]! <= room)) used += heights[at++]!;
  }
  return at;
}
