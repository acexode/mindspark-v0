/**
 * Limits reset at midnight in Lagos. West Africa Time is UTC+1 all year (no daylight saving), so a fixed offset
 * is exact and needs no time-zone database.
 */
const LAGOS_OFFSET_MS = 60 * 60_000;
const DAY_MS = 24 * 60 * 60_000;

/** The Lagos calendar day, "2026-12-21". */
export function lagosDay(at: Date = new Date()): string {
  return new Date(at.getTime() + LAGOS_OFFSET_MS).toISOString().slice(0, 10);
}

/** The Lagos day `n` days before `day` (n may be 0). */
export function daysBefore(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) - n * DAY_MS).toISOString().slice(0, 10);
}

/** The last `n` Lagos days, oldest first, ending with `today`. */
export function lastDays(today: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => daysBefore(today, n - 1 - i));
}
