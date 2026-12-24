/** Small words shared by everything written for a parent. */

/** What to call the child: their first name. Someone who never gave one is "your child". */
export const firstNameOf = (name: string | null | undefined): string => (name ?? "").trim().split(/\s+/)[0] || "Your child";

export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** "Algebra", "Algebra and Indices", "Algebra, Indices and 2 more lessons". */
export function nameSome(names: readonly string[], shown = 2): string {
  const rest = names.length - shown;
  if (rest > 0) return `${names.slice(0, shown).join(", ")} and ${plural(rest, "more lesson", "more lessons")}`;
  return names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
/** "2 December", from a calendar date with no time. */
export const dayWords = (date: string): string => DAY.format(new Date(`${date.slice(0, 10)}T12:00:00Z`));

const LONG = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
export const longDay = (at: string): string => LONG.format(new Date(at));

const ms = (date: string) => Date.parse(`${date.slice(0, 10)}T00:00:00Z`);
/** Whole days from one calendar date to another. */
export const daysFrom = (from: string, to: string): number => Math.round((ms(to) - ms(from)) / 86_400_000);
