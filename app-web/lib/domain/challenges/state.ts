import type { Challenge } from "@/lib/content/challenge-schema";
import { stageMarks, type StageOutcome, type StageAnswer } from "./grade";
import type { ActiveChallenge, ChallengeAttempt, ChallengeState, ExplanationRecord, StageRecord } from "./types";

/**
 * The flow of one challenge, as pure state changes: start, open a hint, record a marked try, record the
 * explanation, finish. Stages unlock in order: a stage is open once every stage before it is settled.
 */
export const MAX_CHALLENGE_ATTEMPTS = 60;
export const MAX_HINTS_PER_STAGE = 3;

export function emptyChallengeState(): ChallengeState {
  return { active: {}, attempts: [] };
}

export function challengeStateOf(profile: { challenges?: ChallengeState }): ChallengeState {
  return { active: profile.challenges?.active ?? {}, attempts: profile.challenges?.attempts ?? [], ...(profile.challenges?.offered ? { offered: profile.challenges.offered } : {}) };
}

const blank = (): StageRecord => ({ tries: 0, hints: 0, earned: 0, ok: false, settled: false });

export function stageRecord(active: ActiveChallenge | undefined, stageId: string): StageRecord {
  return active?.stages[stageId] ?? blank();
}

/** Begins a challenge, or keeps the one in progress unless `restart` is asked. */
export function startChallenge(state: ChallengeState, challengeId: string, now: string, restart = false): ChallengeState {
  if (state.active[challengeId] && !restart) return state;
  return { ...state, active: { ...state.active, [challengeId]: { challengeId, startedAt: now, stages: {} } } };
}

/** Index of the stage the student is on: the first one not settled. Equal to the stage count when all are done. */
export function currentStageIndex(challenge: Pick<Challenge, "stages">, active: ActiveChallenge | undefined): number {
  const index = challenge.stages.findIndex((s) => !stageRecord(active, s.id).settled);
  return index === -1 ? challenge.stages.length : index;
}

/** Why this stage cannot be worked on now, or null. */
export function stageProblem(challenge: Pick<Challenge, "stages">, active: ActiveChallenge | undefined, stageId: string): string | null {
  if (!active) return "Start the challenge first.";
  const index = challenge.stages.findIndex((s) => s.id === stageId);
  if (index === -1) return "That stage is not part of this challenge.";
  const current = currentStageIndex(challenge, active);
  if (index > current) return "Finish the stage before this one first.";
  if (index < current) return "You have already settled this stage.";
  return null;
}

function patchStage(state: ChallengeState, challengeId: string, stageId: string, change: (r: StageRecord) => StageRecord): ChallengeState {
  const active = state.active[challengeId];
  if (!active) return state;
  const stages = { ...active.stages, [stageId]: change(stageRecord(active, stageId)) };
  return { ...state, active: { ...state.active, [challengeId]: { ...active, stages } } };
}

export function withHint(state: ChallengeState, challengeId: string, stageId: string, available: number): ChallengeState {
  return patchStage(state, challengeId, stageId, (r) => (r.settled || r.hints >= Math.min(available, MAX_HINTS_PER_STAGE) ? r : { ...r, hints: r.hints + 1 }));
}

export function withOutcome(state: ChallengeState, challengeId: string, stageId: string, answer: StageAnswer, outcome: StageOutcome): ChallengeState {
  return patchStage(state, challengeId, stageId, (r) =>
    r.settled
      ? r
      : { ...r, tries: outcome.tries, earned: outcome.earned, ok: outcome.ok, settled: outcome.settled, answer, message: outcome.message, ...(outcome.note !== undefined ? { note: outcome.note } : {}) },
  );
}

/** The better explanation stands, so a second go can only help. */
export function withExplanation(state: ChallengeState, challengeId: string, record: ExplanationRecord): ChallengeState {
  const active = state.active[challengeId];
  if (!active) return state;
  const keep = active.explanation && active.explanation.coverage >= record.coverage ? active.explanation : record;
  return { ...state, active: { ...state.active, [challengeId]: { ...active, explanation: keep } } };
}

export function allSettled(challenge: Pick<Challenge, "stages">, active: ActiveChallenge | undefined): boolean {
  return Boolean(active) && challenge.stages.every((s) => stageRecord(active, s.id).settled);
}

export function totals(challenge: Pick<Challenge, "stages">, active: ActiveChallenge | undefined): { earned: number; outOf: number; hints: number; percent: number } {
  let earned = 0;
  let outOf = 0;
  let hints = 0;
  for (const stage of challenge.stages) {
    const r = stageRecord(active, stage.id);
    earned += r.earned;
    outOf += stageMarks(stage);
    hints += r.hints;
  }
  return { earned, outOf, hints, percent: outOf > 0 ? Math.round((100 * earned) / outOf) : 0 };
}

export function finishChallenge(state: ChallengeState, attempt: ChallengeAttempt): ChallengeState {
  const active = { ...state.active };
  delete active[attempt.challengeId];
  return { ...state, active, attempts: [attempt, ...state.attempts].slice(0, MAX_CHALLENGE_ATTEMPTS) };
}

export function attemptsFor(state: ChallengeState, challengeId: string): ChallengeAttempt[] {
  return state.attempts.filter((a) => a.challengeId === challengeId);
}

/** The best finished run of each challenge, by percent, for the cards. */
export function bestByChallenge(state: ChallengeState): Map<string, ChallengeAttempt> {
  const best = new Map<string, ChallengeAttempt>();
  for (const attempt of state.attempts) {
    const current = best.get(attempt.challengeId);
    if (!current || attempt.percent > current.percent) best.set(attempt.challengeId, attempt);
  }
  return best;
}
