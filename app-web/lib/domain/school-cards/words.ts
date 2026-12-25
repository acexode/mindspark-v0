import type { CardSubject, GradeBand, Mark, ReportCard } from "@/lib/domain/school-results/types";

/** The words on and about a report card. Everything here must be true of any card, however good or bad. */

/** "1st", "22nd", "113th". */
export function ordinal(n: number): string {
  const tens = n % 100;
  const last = tens >= 11 && tens <= 13 ? 0 : n % 10;
  return `${n}${["th", "st", "nd", "rd"][last] ?? "th"}`;
}

/** 62.5 as "62.5", 60 as "60", 812 as "812". */
export const figure = (n: number): string => n.toLocaleString("en", { maximumFractionDigits: 1 });
/** Averages always show one decimal place, so a column of them lines up. */
export const average = (n: number): string => n.toFixed(1);
export const markWords = (mark: Mark | undefined): string => (mark === "absent" ? "Abs" : mark === null || mark === undefined ? "–" : figure(mark));

export const termTitle = (card: Pick<ReportCard, "termName" | "year">): string => `${card.termName}, ${card.year}`;

/** A moment, as the date it was where the school is. */
export const dayAt = (at: string, timeZone: string): string => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone }).format(new Date(at));
/** A calendar date, "2027-01-11". */
export const dayOn = (day: string): string => new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));

/** Each grade with the marks it covers: "75 to 100". Totals are whole numbers. */
export function gradeKey(bands: readonly GradeBand[]): Array<{ grade: string; from: number; to: number; remark: string }> {
  const sorted = [...bands].sort((a, b) => b.min - a.min);
  return sorted.map(({ grade, min, remark }, i) => ({ grade, from: min, to: i === 0 ? 100 : sorted[i - 1]!.min - 1, remark }));
}

/** What the average over the terms is called: the year may not be over. */
export const yearWords = (card: Pick<ReportCard, "yearSoFar">): string => (card.yearSoFar ? "Average so far" : "Average for the year");

export function joinWords(words: readonly string[]): string {
  return words.length < 2 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
}

/** Under this, or in the school's bottom grade, a total is one to look into. */
export const LOW_TOTAL = 50;
export function isLow(subject: Pick<CardSubject, "total">, card: Pick<ReportCard, "bands">): boolean {
  const passing = [...card.bands].sort((a, b) => a.min - b.min)[1]?.min;
  return subject.total < LOW_TOTAL || (passing !== undefined && subject.total < passing);
}

export type Reader = { kind: "student" } | { kind: "parent"; name: string };
const NAMED = 3;
const withMark = (s: CardSubject) => `${s.name} (${figure(s.total)})`;

/** What went well and what needs help, in one or two sentences read straight off the card. */
export function inShort(card: Pick<ReportCard, "subjects" | "bands">, reader: Reader): string[] {
  const { subjects } = card;
  if (subjects.length === 0) return ["There are no marks on this report sheet."];
  const whose = reader.kind === "student" ? "Your" : `${reader.name}'s`;
  if (subjects.length === 1) return [`${whose} mark in ${subjects[0]!.name} was ${figure(subjects[0]!.total)} out of 100.`];

  const best = Math.max(...subjects.map((s) => s.total));
  const top = subjects.filter((s) => s.total === best);
  const said =
    top.length > NAMED
      ? `${whose} highest mark was ${figure(best)} out of 100, in ${top.length === subjects.length ? "every subject" : `${top.length} subjects`}.`
      : `${whose} highest mark was in ${joinWords(top.map(withMark))}.`;

  const low = subjects.filter((s) => isLow(s, card)).sort((a, b) => a.total - b.total);
  if (low.length === 0) return [said, "No subject was marked low."];
  if (low.length === subjects.length) return [said, "Every subject needs more work."];
  const named = low.slice(0, NAMED);
  const rest = low.length - named.length;
  return [said, `${joinWords([...named.map(withMark), ...(rest > 0 ? [`${rest} more`] : [])])} ${low.length === 1 ? "needs" : "need"} more work.`];
}

/** "Up from 58.1 the term before": only between two terms running at the same school. */
export function sinceLast(card: ReportCard, before: ReportCard | undefined): string | null {
  if (!before || before.year !== card.year || before.term !== card.term - 1 || before.school.name !== card.school.name) return null;
  if (average(before.average) === average(card.average)) return "The same as the term before";
  return `${card.average > before.average ? "Up" : "Down"} from ${average(before.average)} the term before`;
}
