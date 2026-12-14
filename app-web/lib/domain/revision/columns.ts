import type { RevisionSection } from "@/lib/content/revision-schema";

/**
 * Splits a card's sections into two columns, keeping reading order (down the
 * first column, then the second). The split falls where the two estimated
 * heights are closest. Browsers do not balance CSS multi-column across printed
 * pages, so the sheet lays out its own two flows instead.
 */
export function splitIntoColumns<T extends RevisionSection>(sections: T[]): [T[], T[]] {
  if (sections.length < 2) return [sections, []];
  const weights = sections.map(sectionWeight);
  const total = weights.reduce((a, b) => a + b, 0);

  let best = 1;
  let bestGap = Infinity;
  let running = 0;
  for (let i = 1; i < sections.length; i++) {
    running += weights[i - 1];
    const gap = Math.abs(total - 2 * running);
    if (gap < bestGap) {
      bestGap = gap;
      best = i;
    }
  }
  return [sections.slice(0, best), sections.slice(best)];
}

/** Rough height in lines of a ~50-character column. Only the ratios matter. */
export function sectionWeight(section: RevisionSection): number {
  const lines = (text: string) => Math.max(1, Math.ceil(stripMaths(text).length / 50));
  const heading = 2;
  switch (section.kind) {
    case "definitions":
      return heading + section.items.reduce((sum, item) => sum + 1.4 + lines(item.text), 0);
    case "formulas":
      return heading + section.items.reduce((sum, item) => sum + 3 + (item.note ? lines(item.note) : 0), 0);
    case "facts":
    case "tips":
      return heading + section.items.reduce((sum, item) => sum + 0.4 + lines(item.text), 0);
    case "table":
      return heading + 1.5 + section.rows.reduce((sum, row) => sum + 0.6 + Math.max(...row.map((cell) => Math.ceil(cell.length / 28))), 0);
    case "diagram":
      return heading + 12 + (section.caption ? lines(section.caption) : 0);
  }
}

/** Maths renders far narrower than its LaTeX source. */
function stripMaths(text: string): string {
  return text.replace(/\$([^$]+)\$/g, (_, latex: string) => "x".repeat(Math.ceil(latex.length / 3)));
}
