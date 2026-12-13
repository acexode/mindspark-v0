import { addDays, isIsoDate } from "./dates";
import { SLOT_MINUTES, type DayMinutes, type MarkStatus, type PlanMark, type PlannerSettings, type PlannerState } from "./types";

/** Half an hour to four hours a day, in half-hour steps. */
export const MINUTE_OPTIONS = [30, 60, 90, 120, 180, 240] as const;
const MAX_MINUTES = 240;
const KEEP_MARK_DAYS = 28;

export function examDateFor(settings: PlannerSettings, subjectId: string): string | null {
  const own = settings.subjectExamDates[subjectId];
  if (own && isIsoDate(own)) return own;
  return isIsoDate(settings.examDate) ? settings.examDate : null;
}

export interface SettingsInput {
  examDate: string;
  subjectExamDates?: Record<string, string>;
  dayMinutes: number[];
}

export type SettingsResult = { ok: true; settings: PlannerSettings } | { ok: false; message: string };

/** Validates what the form sent. `subjectIds` are the student's enrolled subjects; other keys are dropped. */
export function normaliseSettings(input: SettingsInput, subjectIds: readonly string[], today: string, now: string, startedOn = today): SettingsResult {
  if (!isIsoDate(input.examDate) || input.examDate <= today) return { ok: false, message: "Choose an exam date after today." };
  if (input.examDate > addDays(today, 730)) return { ok: false, message: "Choose an exam date within the next two years." };
  if (!Array.isArray(input.dayMinutes) || input.dayMinutes.length !== 7) return { ok: false, message: "Choose your study days." };

  const dayMinutes = input.dayMinutes.map((m) =>
    Number.isFinite(m) ? Math.min(MAX_MINUTES, Math.max(0, Math.round(m / SLOT_MINUTES) * SLOT_MINUTES)) : 0,
  ) as DayMinutes;
  if (dayMinutes.every((m) => m === 0)) return { ok: false, message: "Pick at least one day you can study." };

  const subjectExamDates: Record<string, string> = {};
  for (const [id, date] of Object.entries(input.subjectExamDates ?? {})) {
    if (!subjectIds.includes(id) || !date || date === input.examDate) continue;
    if (!isIsoDate(date) || date <= today) return { ok: false, message: "Each exam date must be after today." };
    subjectExamDates[id] = date;
  }
  return { ok: true, settings: { examDate: input.examDate, subjectExamDates, dayMinutes, startedOn, updatedAt: now } };
}

export function defaultDayMinutes(): DayMinutes {
  return [60, 60, 60, 60, 60, 120, 0];
}

/**
 * Records (or with `status: null`, clears) a mark. Only today and earlier can be marked:
 * the future is still being planned. Old marks are dropped.
 */
export function applyMark(state: PlannerState, mark: Omit<PlanMark, "status" | "at">, status: MarkStatus | null, date: string, today: string, now: string): PlannerState {
  if (date > today) return state;
  const cutoff = addDays(today, -KEEP_MARK_DAYS);
  const kept = Object.fromEntries(Object.entries(state.marks).filter(([day]) => day >= cutoff));
  const others = (kept[date] ?? []).filter((m) => m.key !== mark.key);
  const next = status ? [...others, { ...mark, status, at: now }] : others;
  return { ...state, marks: { ...kept, [date]: next } };
}
