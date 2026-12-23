/** Days between dates, and a date some time away. Dates are "2026-12-23", with no clock or time zone in them. */
const DAY = 86_400_000;
const parse = (date: string): Date | null => {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(date);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toISOString().slice(0, 10) === date ? d : null;
};
const write = (d: Date) => d.toISOString().slice(0, 10);

/** Months later on the same day, or the month's last day when it is shorter: 31 January and a month is 28 February. */
function addMonths(d: Date, months: number): Date {
  const first = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(d.getUTCDate(), last)));
}

export interface Gap {
  days: number;
  years: number;
  months: number;
  /** Days left after the whole years and months. */
  rest: number;
}
/** The order of the two dates does not matter. */
export function between(a: string, b: string): Gap | null {
  const one = parse(a);
  const two = parse(b);
  if (!one || !two) return null;
  const [from, to] = one <= two ? [one, two] : [two, one];
  let months = (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + to.getUTCMonth() - from.getUTCMonth();
  if (addMonths(from, months) > to) months -= 1;
  return { days: (to.getTime() - from.getTime()) / DAY, years: Math.floor(months / 12), months: months % 12, rest: Math.round((to.getTime() - addMonths(from, months).getTime()) / DAY) };
}

export function away(date: string, by: { months: number; days: number }): string | null {
  const from = parse(date);
  if (!from) return null;
  const to = new Date(addMonths(from, by.months).getTime() + by.days * DAY);
  return Number.isNaN(to.getTime()) || to.getUTCFullYear() < 1 || to.getUTCFullYear() > 9999 ? null : write(to);
}

export function inFull(date: string): string {
  const d = parse(date);
  return d ? d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "";
}
const many = (n: number, one: string) => `${n.toLocaleString("en-GB")} ${one}${n === 1 ? "" : "s"}`;
export function gapInWords({ years, months, rest }: Gap): string {
  const parts = [years && many(years, "year"), months && many(months, "month"), rest && many(rest, "day")].filter(Boolean) as string[];
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : (parts[0] ?? "The same day");
}
export { many };
