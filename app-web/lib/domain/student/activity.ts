/**
 * What a student did each day: questions answered, how many were right, lessons opened. It feeds the weekly chart on
 * Progress and the "this week" card on the dashboard. Pure and date-string based, so there are no timezone surprises
 * on the server: a "day" is the student's local date (Nigeria, UTC+1), decided once by `localDate`.
 */
export interface DayActivity {
  answered: number;
  correct: number;
  lessons: number;
}

/** Keyed by `YYYY-MM-DD`. */
export type ActivityLog = Record<string, DayActivity>;

export interface ActivityEvent {
  /** An auto-graded answer was submitted. */
  answered?: { correct: boolean };
  /** A lesson was opened. */
  lesson?: boolean;
}

const KEEP_DAYS = 400;
const DAY_MS = 86_400_000;

/** Made once: building a formatter costs far more than using one, and memory calls this per evidence event. */
const LAGOS_DATE = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" });

const LAGOS_HOUR = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", hour: "2-digit", hour12: false });

/** The calendar date in Nigeria, whatever the server's own clock says. */
export function localDate(now: Date = new Date()): string {
  return LAGOS_DATE.format(now);
}

const toUtc = (date: string) => Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)));
const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function recordActivity(log: ActivityLog | undefined, date: string, event: ActivityEvent): ActivityLog {
  const current = log?.[date] ?? { answered: 0, correct: 0, lessons: 0 };
  const next: DayActivity = {
    answered: current.answered + (event.answered ? 1 : 0),
    correct: current.correct + (event.answered?.correct ? 1 : 0),
    lessons: current.lessons + (event.lesson ? 1 : 0),
  };
  const cutoff = fromUtc(toUtc(date) - KEEP_DAYS * DAY_MS);
  const kept = Object.fromEntries(Object.entries(log ?? {}).filter(([day]) => day >= cutoff));
  return { ...kept, [date]: next };
}

const studied = (day: DayActivity | undefined) => day !== undefined && day.answered + day.lessons > 0;

/** Days in a row with a lesson opened or a question answered. A day not studied yet leaves yesterday's streak standing until midnight. */
export function studyStreak(log: ActivityLog | undefined, today: string): number {
  let at = toUtc(today);
  if (!studied(log?.[today])) at -= DAY_MS;
  let days = 0;
  for (; studied(log?.[fromUtc(at)]); at -= DAY_MS) days += 1;
  return days;
}

/** The longest run of days in the log: a streak once reached stays reached. */
export function bestStreak(log: ActivityLog | undefined): number {
  return Object.keys(log ?? {}).reduce((best, day) => Math.max(best, studyStreak(log, day)), 0);
}

export interface WeekDay extends DayActivity {
  date: string;
  /** Mon, Tue … */
  label: string;
  isToday: boolean;
  future: boolean;
}

const LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** The Monday-to-Sunday week that contains `today`. Days after today are flagged so the chart can leave them empty. */
export function weekDays(log: ActivityLog | undefined, today: string): WeekDay[] {
  const todayMs = toUtc(today);
  const sinceMonday = (new Date(todayMs).getUTCDay() + 6) % 7;
  const monday = todayMs - sinceMonday * DAY_MS;
  return Array.from({ length: 7 }, (_, i) => {
    const date = fromUtc(monday + i * DAY_MS);
    const day = log?.[date] ?? { answered: 0, correct: 0, lessons: 0 };
    return { ...day, date, label: LABELS[(i + 1) % 7], isToday: date === today, future: date > today };
  });
}

export interface WeekTotals {
  answered: number;
  correct: number;
  lessons: number;
  /** Percent of answers that were right, or null when nothing was answered. */
  accuracy: number | null;
}

export function weekTotals(days: WeekDay[]): WeekTotals {
  const answered = days.reduce((sum, d) => sum + d.answered, 0);
  const correct = days.reduce((sum, d) => sum + d.correct, 0);
  const lessons = days.reduce((sum, d) => sum + d.lessons, 0);
  return { answered, correct, lessons, accuracy: answered > 0 ? Math.round((correct / answered) * 100) : null };
}

/** Totals for the seven days before this week began, so the dashboard can say "+12 vs last week". */
export function previousWeekAnswered(log: ActivityLog | undefined, today: string): number {
  const lastWeekToday = fromUtc(toUtc(today) - 7 * DAY_MS);
  return weekTotals(weekDays(log, lastWeekToday)).answered;
}

/** The hour of day in Nigeria (0–23). */
export function localHour(now: Date = new Date()): number {
  return Number(LAGOS_HOUR.format(now)) % 24;
}

export function greeting(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}
