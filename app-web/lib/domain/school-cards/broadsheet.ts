import type { ReportCard } from "@/lib/domain/school-results/types";

/** A whole class on one table: every student down the side, every subject across. Cut into pages with the names and headings on each. */
export interface BroadsheetSubject {
  key: string;
  name: string;
  /** Over those who take it. */
  average: number;
  highest: number;
  lowest: number;
  taking: number;
}
export interface BroadsheetRow {
  no: number;
  id: string;
  name: string;
  /** Subject key -> total and grade. Nothing for a subject not taken. */
  marks: Record<string, { total: number; grade: string } | undefined>;
  taken: number;
  total: number;
  average: number;
  position?: number;
}
export interface BroadsheetPage {
  rows: BroadsheetRow[];
  subjects: BroadsheetSubject[];
  /** The class figures under the last names. */
  figures: boolean;
  /** Totals and average stand after the last subject. */
  totals: boolean;
}

export const ROWS_A_PAGE = 30;
export const SUBJECTS_A_PAGE = 16;

const oneDecimal = (n: number) => Math.round(n * 10) / 10;
const chunks = <T>(list: readonly T[], size: number): T[][] => (list.length === 0 ? [[]] : Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size)));

/** Subjects in the order the cards have them: most of the class first, then those only some take. */
function subjectsOf(cards: readonly ReportCard[]): BroadsheetSubject[] {
  const found = new Map<string, { name: string; at: number; totals: number[] }>();
  for (const card of cards)
    card.subjects.forEach((s, at) => {
      const seen = found.get(s.key) ?? { name: s.name, at, totals: [] };
      seen.at = Math.max(seen.at, at);
      seen.totals.push(s.total);
      found.set(s.key, seen);
    });
  return [...found]
    .sort(([, a], [, b]) => a.at - b.at || a.name.localeCompare(b.name))
    .map(([key, { name, totals }]) => ({ key, name, average: oneDecimal(totals.reduce((n, t) => n + t, 0) / totals.length), highest: Math.max(...totals), lowest: Math.min(...totals), taking: totals.length }));
}

export interface Broadsheet {
  pages: BroadsheetPage[];
  students: number;
  average: number | null;
  positions: boolean;
}

export function broadsheetOf(cards: ReadonlyArray<{ studentId: string; card: ReportCard }>): Broadsheet {
  const subjects = subjectsOf(cards.map((c) => c.card));
  const rows: BroadsheetRow[] = inListOrder(cards).map(({ studentId, card }, i) => ({
    no: i + 1,
    id: studentId,
    name: card.student.name,
    marks: Object.fromEntries(card.subjects.map((s) => [s.key, { total: s.total, grade: s.grade }])),
    taken: card.subjects.length,
    total: card.total,
    average: card.average,
    ...(card.position !== undefined ? { position: card.position } : {}),
  }));
  const across = chunks(subjects, SUBJECTS_A_PAGE);
  const down = chunks(rows, ROWS_A_PAGE);
  const marked = rows.filter((r) => r.taken > 0);
  return {
    pages: down.flatMap((some, d) => across.map((these, a) => ({ rows: some, subjects: these, figures: d === down.length - 1, totals: a === across.length - 1 }))),
    students: rows.length,
    average: marked.length > 0 ? oneDecimal(marked.reduce((n, r) => n + r.average, 0) / marked.length) : null,
    positions: rows.some((r) => r.position !== undefined),
  };
}

/** The order of the class list. */
export function inListOrder<T extends { card: ReportCard }>(cards: readonly T[]): T[] {
  return [...cards].sort((a, b) => a.card.student.name.localeCompare(b.card.student.name, "en", { sensitivity: "base" }));
}
