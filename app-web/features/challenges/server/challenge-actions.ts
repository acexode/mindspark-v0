"use server";

import { getChallenge } from "@/lib/content/challenges";
import type { LimitKind } from "@/lib/domain/ai-usage/limits";
import { answerProblem, markStage, maxTries, MAX_SHORT_CHARS, type StageAnswer } from "@/lib/domain/challenges/grade";
import { challengeConcepts, conceptResults, scoreAttempt } from "@/lib/domain/challenges/scoring";
import { allSettled, challengeStateOf, stageProblem, stageRecord, startChallenge, withExplanation, withHint, withOutcome } from "@/lib/domain/challenges/state";
import type { XpBreakdown } from "@/lib/domain/challenges/types";
import { isUnitId, parseNumberInput } from "@/lib/domain/challenges/units";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { MAX_ANSWER_CHARS, MIN_WORDS } from "@/lib/domain/teach-back/result";
import { audienceFor } from "@/lib/domain/teach-back/spec";
import { wordCount } from "@/lib/domain/teach-back/text";
import { markChallengeExplanation } from "@/lib/server/challenges/explain";
import { applyChallengeResult } from "@/lib/server/challenges/record";
import { conceptLinks, explanationView, stageView, type ConceptLink, type ExplanationView, type StageView } from "@/lib/server/challenges/view";
import { logEvidence } from "@/lib/server/evidence/store";
import { currentSessionId, readProfile, updateProfile } from "@/lib/server/profile/store";
import { todayIso } from "@/lib/server/utme/service";

type Result<T> = ({ ok: true } & T) | { ok: false; message: string };

const NOT_FOUND = { ok: false as const, message: "That challenge is not available." };

async function activeFor(challengeId: string) {
  const profile = await readProfile();
  return profile ? challengeStateOf(profile).active[challengeId] : undefined;
}

/** Starts a challenge, or keeps the one in progress unless `restart` is asked. */
export async function beginChallenge(challengeId: string, restart = false): Promise<Result<object>> {
  if (!getChallenge(challengeId)) return NOT_FOUND;
  const profile = await updateProfile((p) => ({ ...p, challenges: startChallenge(challengeStateOf(p), challengeId, new Date().toISOString(), restart) }));
  return challengeStateOf(profile).active[challengeId] ? { ok: true } : { ok: false, message: "The challenge could not start. Try again." };
}

/** Opens the next hint on the current stage. Costs XP at the end, never marks. */
export async function openHint(challengeId: string, stageId: string): Promise<Result<{ hints: string[] }>> {
  const challenge = getChallenge(challengeId);
  const stage = challenge?.stages.find((s) => s.id === stageId);
  if (!challenge || !stage) return NOT_FOUND;
  const problem = stageProblem(challenge, await activeFor(challengeId), stageId);
  if (problem) return { ok: false, message: problem };
  const profile = await updateProfile((p) => ({ ...p, challenges: withHint(challengeStateOf(p), challengeId, stageId, stage.hints.length) }));
  const record = stageRecord(challengeStateOf(profile).active[challengeId], stageId);
  return { ok: true, hints: stage.hints.slice(0, record.hints) };
}

/** Turns what the browser sent into an answer of the stage's kind, or null. Never trusts its shape. */
function readAnswer(raw: unknown): StageAnswer | null {
  if (!raw || typeof raw !== "object") return null;
  const a = raw as Record<string, unknown>;
  const text = (v: unknown, max = 40) => (typeof v === "string" ? v.slice(0, max) : "");
  const list = (v: unknown) => (Array.isArray(v) ? v.slice(0, 10).map((x) => text(x)) : []);
  switch (a.kind) {
    case "numeric": {
      const value = parseNumberInput(typeof a.value === "number" ? a.value : text(a.value, 40));
      if (value === null || !isUnitId(a.unit)) return null;
      return { kind: "numeric", value, unit: a.unit };
    }
    case "mcq":
      return { kind: "mcq", optionId: text(a.optionId, 4) };
    case "order":
      return { kind: "order", order: list(a.order) };
    case "short":
      return { kind: "short", text: text(a.text, MAX_SHORT_CHARS + 1).trim() };
    case "choice":
      return { kind: "choice", optionId: text(a.optionId, 4), reasonIds: list(a.reasonIds) };
    default:
      return null;
  }
}

/** Marks the current stage on the server and keeps the result. The answer and solution come back once it is settled. */
export async function submitStage(challengeId: string, stageId: string, raw: unknown): Promise<Result<{ view: StageView }>> {
  const challenge = getChallenge(challengeId);
  const stage = challenge?.stages.find((s) => s.id === stageId);
  if (!challenge || !stage) return NOT_FOUND;
  const active = await activeFor(challengeId);
  const problem = stageProblem(challenge, active, stageId);
  if (problem) return { ok: false, message: problem };
  const answer = readAnswer(raw);
  if (!answer) return { ok: false, message: stage.kind === "numeric" ? "Enter a number (commas are fine) and choose a unit." : "Answer the stage first." };
  const shape = answerProblem(stage, answer);
  if (shape) return { ok: false, message: shape };

  const before = stageRecord(active, stageId);
  if (before.tries >= maxTries(stage)) return { ok: false, message: "You have used your tries on this stage." };
  const outcome = markStage(stage, answer, before.tries);
  const profile = await updateProfile((p) => {
    // Only the try the student saw counts: a second tab cannot mark the same try twice.
    const now = stageRecord(challengeStateOf(p).active[challengeId], stageId);
    return now.tries !== before.tries ? p : { ...p, challenges: withOutcome(challengeStateOf(p), challengeId, stageId, answer, outcome) };
  });
  return { ok: true, view: stageView(stage, stageRecord(challengeStateOf(profile).active[challengeId], stageId)) };
}

/** Marks the optional closing explanation: quick check always, a model when one answers. The better try is kept. */
export async function explainChallenge(challengeId: string, text: string): Promise<Result<{ explanation: ExplanationView; limited: LimitKind | null }>> {
  const challenge = getChallenge(challengeId);
  if (!challenge) return NOT_FOUND;
  const profile = await readProfile();
  const active = profile ? challengeStateOf(profile).active[challengeId] : undefined;
  if (!profile || !allSettled(challenge, active)) return { ok: false, message: "Finish every stage first." };
  const answer = typeof text === "string" ? text.trim() : "";
  if (answer.length > MAX_ANSWER_CHARS) return { ok: false, message: "That is longer than we can mark. Keep it to the main steps." };
  if (wordCount(answer) < MIN_WORDS) return { ok: false, message: "Write a little more: a few sentences on how you worked it out." };

  const marked = await markChallengeExplanation(challenge, answer, audienceFor(profile));
  if (!marked.ok) return marked;
  const saved = await updateProfile((p) => ({ ...p, challenges: withExplanation(challengeStateOf(p), challengeId, marked.record) }));
  const kept = challengeStateOf(saved).active[challengeId]?.explanation ?? marked.record;
  return { ok: true, explanation: explanationView(challenge, kept), limited: marked.limited ?? null };
}

export interface ChallengeFinish {
  percent: number;
  earned: number;
  outOf: number;
  hints: number;
  xp: XpBreakdown;
  countedForMastery: boolean;
  explanation: number | null;
  concepts: Array<ConceptLink & { correct: boolean }>;
}

/** Scores the run on the server, keeps it, and (first finish only) counts each concept towards mastery. */
export async function finishChallengeRun(challengeId: string): Promise<Result<{ finish: ChallengeFinish }>> {
  const challenge = getChallenge(challengeId);
  if (!challenge) return NOT_FOUND;
  const profile = await readProfile();
  const state = profile ? challengeStateOf(profile) : null;
  const active = state?.active[challengeId];
  if (!state || !active || !allSettled(challenge, active)) return { ok: false, message: "Finish every stage first." };

  const attempt = scoreAttempt(challenge, active, state, new Date().toISOString());
  const results = conceptResults(challenge, active);
  const trail: EvidenceEvent[] = [];
  await updateProfile((p) => (challengeStateOf(p).active[challengeId]?.startedAt === active.startedAt ? applyChallengeResult(p, challenge, active, attempt, todayIso(), trail) : p));
  await logEvidence(await currentSessionId(), trail);

  const concepts = conceptLinks(challengeConcepts(challenge)).map((link) => ({ ...link, correct: results.find((r) => r.subtopicId === link.id)?.correct ?? false }));
  const { percent, earned, outOf, hints, xp, countedForMastery, explanation } = attempt;
  return { ok: true, finish: { percent, earned, outOf, hints, xp, countedForMastery, explanation, concepts } };
}
