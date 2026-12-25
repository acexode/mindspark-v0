import type { SchoolCalendar } from "./types";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const YEAR = /^(\d{4})\/(\d{4})$/;
const LONGEST_TERM_DAYS = 200;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The school years offered: last year's, this one and the next. A year starts in the second half of the calendar year. */
export function schoolYears(today: string): { years: string[]; now: string } {
  const [year = 0, month = 1] = today.split("-").map(Number);
  const start = month >= 8 ? year : year - 1;
  const name = (from: number) => `${from}/${from + 1}`;
  return { years: [name(start - 1), name(start), name(start + 1)], now: name(start) };
}

/** Today's date where the school is. */
export const todayIn = (timeZone: string, now = Date.now()) => new Intl.DateTimeFormat("en-CA", { timeZone }).format(now);

/** "Mon 11 Jan 2027". */
export const dateWords = (day: string) => new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(Date.parse(`${day}T00:00:00Z`));

export type CalendarErrors = Partial<Record<keyof SchoolCalendar, string>>;

export function calendarErrors(c: SchoolCalendar, terms: number, yearLabel: string): CalendarErrors {
  const errors: CalendarErrors = {};
  const year = YEAR.exec(c.year);
  if (!year || Number(year[2]) !== Number(year[1]) + 1) errors.year = `Choose the ${yearLabel.toLowerCase()}.`;
  if (!Number.isInteger(c.term) || c.term < 0 || c.term >= terms) errors.term = "Choose the term.";
  const day = (value: string) => (DAY.test(value) ? Date.parse(`${value}T00:00:00Z`) : NaN);
  const [from, to] = [day(c.startsOn), day(c.endsOn)];
  if (Number.isNaN(from)) errors.startsOn = "Choose the first day.";
  if (Number.isNaN(to)) errors.endsOn = "Choose the last day.";
  if (Object.keys(errors).length > 0) return errors;
  if (to <= from) errors.endsOn = "The last day comes after the first.";
  else if (to - from > LONGEST_TERM_DAYS * DAY_MS) errors.endsOn = "That's too long for one term. Check the dates.";
  else if (Math.abs(new Date(from).getUTCFullYear() - Number(year![1])) > 1) errors.startsOn = `That date isn't in ${c.year}.`;
  return errors;
}
