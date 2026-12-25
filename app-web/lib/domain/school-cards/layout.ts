import type { ReportCard } from "@/lib/domain/school-results/types";

/**
 * How a card is laid out on one A4 page. Which columns there are follows from the card; how tight they are set follows from
 * how much there is to fit. Heights are millimetres measured from print (tests/e2e/schools/cards.spec.ts checks the result).
 */
export interface SheetColumns {
  /** Beside the subject: how wide its name may be follows from the rest. */
  parts: ReportCard["parts"];
  /** Terms before this one, by position: only in the last term. */
  earlier: number[];
  year: boolean;
  /** Left to the grade key when the table is full. */
  remark: boolean;
  position: boolean;
  comparisons: boolean;
  count: number;
}

const NARROW_COLUMNS = 12;

export function columnsOf(card: Pick<ReportCard, "parts" | "subjects" | "term">): SheetColumns {
  const any = (has: (s: ReportCard["subjects"][number]) => unknown) => card.subjects.some((s) => has(s) !== undefined);
  const terms = Math.max(0, ...card.subjects.map((s) => s.terms?.length ?? 0));
  const earlier = Array.from({ length: Math.max(0, Math.min(terms - 1, card.term)) }, (_, i) => i);
  const position = any((s) => s.position);
  const comparisons = any((s) => s.classAverage);
  const year = any((s) => s.yearAverage);
  const narrow = card.parts.length + 2 + earlier.length + Number(year) + Number(position) + (comparisons ? 3 : 0);
  const remark = narrow < NARROW_COLUMNS;
  return { parts: card.parts, earlier, year, remark, position, comparisons, count: 1 + narrow + Number(remark) };
}

/** 0 is roomy. Each step makes rows and words smaller. */
export type Fit = 0 | 1 | 2 | 3;
/** What a page holds beside the marks, the ratings and the words people wrote. */
const FIXED = 118;
const ROW = [7.2, 6.4, 5.6, 4.9] as const;
/** Letters on one line of a comment, and the height of that line. */
const LINE = [92, 98, 106, 118] as const;
const LEAD = [5.2, 4.8, 4.4, 3.9] as const;
const PAGE = 297;
/** A name this long takes two lines in the marks table. */
const LONG_NAME = 26;
export const CORRECTIONS_SHOWN = 6;

const lines = (text: string | undefined, fit: Fit) => Math.max(1, (text ?? "").split("\n").reduce((n, part) => n + Math.max(1, Math.ceil(part.length / LINE[fit])), 0));

export function heightOf(card: ReportCard, fit: Fit): number {
  const long = card.subjects.filter((s) => s.name.length > LONG_NAME).length;
  const rows = card.subjects.length * ROW[fit] + long * (ROW[fit] * 0.55);
  const words = (lines(card.teacherComment?.text, fit) + lines(card.headComment?.text, fit)) * LEAD[fit];
  const ratings = Math.ceil(card.ratings.length / 2) * LEAD[fit] * 1.15;
  const corrected = Math.min(card.corrections.length, CORRECTIONS_SHOWN) * LEAD[fit];
  return FIXED + rows + words + ratings + corrected;
}

export function fitOf(card: ReportCard): Fit {
  return ([0, 1, 2] as const).find((fit) => heightOf(card, fit) <= PAGE) ?? 3;
}
