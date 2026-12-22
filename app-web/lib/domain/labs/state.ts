import type { ActiveLab, LabAttempt, LabRow, LabState, NamingPart, NamingResult, TestRecord } from "./types";

/**
 * The student's lab record (`StudentProfile.labs`): experiments in progress, keyed by lab id, and finished attempts,
 * newest first. Pure: the server writes it through `updateProfile`.
 */
export const MAX_LAB_ATTEMPTS = 60;

/** Share of the whole experiment for each part. The prediction is never marked: being wrong first is how it teaches. */
export const PART_WEIGHTS = { readings: 0.4, analysis: 0.3, conclusion: 0.3 } as const;
/** An experiment counts as a right answer for mastery from this percent. */
export const LAB_PASS_PERCENT = 60;

export function emptyLabState(): LabState {
  return { active: {}, attempts: [] };
}

export function labStateOf(profile: { labs?: LabState }): LabState {
  const labs = profile.labs;
  return { active: labs?.active ?? {}, attempts: labs?.attempts ?? [] };
}

/** Begins an experiment with this seed, or keeps the one in progress (a reload must not change the bench). */
export function startLab(state: LabState, labId: string, seed: number, now: string, restart = false): LabState {
  if (state.active[labId] && !restart) return state;
  const active: ActiveLab = { labId, seed, startedAt: now };
  return { ...state, active: { ...state.active, [labId]: active } };
}

function patch(state: LabState, labId: string, change: (active: ActiveLab) => ActiveLab): LabState {
  const current = state.active[labId];
  if (!current) return state;
  return { ...state, active: { ...state.active, [labId]: change(current) } };
}

/** The first prediction stands: changing it after seeing the bench would defeat the point. */
export function withPrediction(state: LabState, labId: string, optionId: string, correct: boolean): LabState {
  return patch(state, labId, (a) => (a.prediction ? a : { ...a, prediction: { optionId, correct } }));
}

export function withReadings(state: LabState, labId: string, rows: LabRow[], summary: { ok: number; total: number; complete: boolean }): LabState {
  // New readings change the line, so earlier analysis no longer applies.
  return patch(state, labId, (a) => ({ ...a, rows, readings: summary, analysis: summary.complete ? a.analysis : undefined }));
}

export function withAnalysis(state: LabState, labId: string, id: string, result: { value: number; ok: boolean; tries: number }): LabState {
  return patch(state, labId, (a) => ({ ...a, analysis: { ...(a.analysis ?? {}), [id]: result } }));
}

/** The notebook as checked. Naming the salt rests on it, so an incomplete notebook clears any naming. */
export function withNotebook(state: LabState, labId: string, notebook: TestRecord[], check: { ok: number; total: number; complete: boolean; missed: string[] }): LabState {
  const { missed, ok, total, complete } = check;
  return patch(state, labId, (a) => ({ ...a, notebook, missed, readings: { ok, total, complete }, naming: complete ? a.naming : undefined }));
}

export function withNaming(state: LabState, labId: string, part: NamingPart, result: NamingResult): LabState {
  return patch(state, labId, (a) => ({ ...a, naming: { ...(a.naming ?? {}), [part]: result } }));
}

export function finishLab(state: LabState, attempt: LabAttempt): LabState {
  const active = { ...state.active };
  delete active[attempt.labId];
  return { active, attempts: [attempt, ...state.attempts].slice(0, MAX_LAB_ATTEMPTS) };
}

export interface PartScores {
  readings: { ok: number; total: number };
  analysis: { earned: number; outOf: number };
  conclusion: { marks: number; outOf: number };
}

export function labPercent(parts: PartScores): number {
  const share = (n: number, d: number) => (d > 0 ? n / d : 0);
  const value =
    PART_WEIGHTS.readings * share(parts.readings.ok, parts.readings.total) +
    PART_WEIGHTS.analysis * share(parts.analysis.earned, parts.analysis.outOf) +
    PART_WEIGHTS.conclusion * share(parts.conclusion.marks, parts.conclusion.outOf);
  return Math.round(value * 100);
}

export function labPassed(percent: number): boolean {
  return percent >= LAB_PASS_PERCENT;
}

/** The student's best finished attempt at each lab, for the Labs list. */
export function bestByLab(state: LabState): Map<string, LabAttempt> {
  const best = new Map<string, LabAttempt>();
  for (const attempt of state.attempts) {
    const current = best.get(attempt.labId);
    if (!current || attempt.percent > current.percent) best.set(attempt.labId, attempt);
  }
  return best;
}
