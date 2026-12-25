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

/** 0 is roomy. Each step makes rows, words and the spaces between smaller (`data-fit` in src/school-cards.css). */
export type Fit = 0 | 1 | 2 | 3;
/** Everything that is on every sheet: letterhead, name, headings, figures, attendance, signatures and the grade key. */
const ALWAYS = [180, 172, 157, 143] as const;
const ROW = [7.2, 6.4, 5.6, 4.8] as const;
/** The height of a line of a comment, and the letters on it: the two comments stand side by side. */
const LEAD = [5.2, 4.8, 4.4, 3.8] as const;
const LETTERS = [44, 46, 48, 53] as const;
/** The page, with a little to spare for a printer that disagrees. */
const PAGE = 288;
/** What a wide table's headings add, and how long a name can be before it takes two lines. */
const WIDE = 5;
const NAME_LETTERS = { wide: 18, usual: 32 } as const;
/** A student's name longer than this has a line to itself, over the class and admission number. */
export const STUDENT_LETTERS = 28;
const KEY_LETTERS = 120;
const RATINGS_BESIDE = 6;
export const CORRECTIONS_SHOWN = 6;

const linesOf = (text: string | undefined, letters: number) => (text ?? "").split("\n").reduce((n, part) => n + Math.max(1, Math.ceil(part.length / letters)), 0);

export function heightOf(card: ReportCard, fit: Fit): number {
  const wide = !columnsOf(card).remark;
  const names = card.subjects.filter((s) => s.name.length > NAME_LETTERS[wide ? "wide" : "usual"]).length;
  const words = Math.max(linesOf(card.teacherComment?.text, LETTERS[fit]), linesOf(card.headComment?.text, LETTERS[fit]));
  const ratings = Math.max(0, Math.ceil((card.ratings.length - RATINGS_BESIDE) / 2));
  const corrected = card.corrections.slice(-CORRECTIONS_SHOWN).reduce((n, c) => n + c.said.length + 24, 0);
  return (
    ALWAYS[fit] +
    (wide ? WIDE : 0) +
    (card.student.name.length > STUDENT_LETTERS ? 12 : 0) +
    card.subjects.length * ROW[fit] +
    names * ROW[fit] * 0.4 +
    words * LEAD[fit] +
    ratings * LEAD[fit] * 1.15 +
    Math.ceil(corrected / KEY_LETTERS) * 4
  );
}

export function fitOf(card: ReportCard): Fit {
  return ([0, 1, 2] as const).find((fit) => heightOf(card, fit) <= PAGE) ?? 3;
}

/** For a sheet too full even for the smallest fit (eighteen subjects and an essay for a comment): everything on it a little smaller, so it is still one page. */
export function shrinkOf(card: ReportCard): number {
  const height = heightOf(card, 3);
  return height <= PAGE ? 1 : Math.max(0.6, Math.floor((PAGE / height) * 100) / 100);
}
