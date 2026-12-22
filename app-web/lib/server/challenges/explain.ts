import "server-only";
import type { Challenge } from "@/lib/content/challenge-schema";
import type { ExplanationRecord } from "@/lib/domain/challenges/types";
import { coverage } from "@/lib/domain/teach-back/result";
import type { TeachBackSpec } from "@/lib/domain/teach-back/types";
import type { LimitKind } from "@/lib/domain/ai-usage/limits";
import { markExplanation, type MarkInput } from "@/lib/server/teach-back/mark";

/**
 * The closing "explain your approach" box, marked like Teach Me Back: the offline phrase check always runs against
 * the challenge's key points, and a model (through the usage meter, as "challenge-explain") refines it when one is
 * available. Coverage is computed by code, never by the model. Nothing here changes mastery.
 */
export function explainSpec(challenge: Pick<Challenge, "id" | "explain">): TeachBackSpec {
  return {
    subtopicId: challenge.id,
    prompt: challenge.explain.prompt,
    source: "content",
    points: challenge.explain.keyPoints.map((p) => ({ id: p.id, text: p.text, ask: p.ask, accept: p.accept })),
    errors: challenge.explain.commonErrors,
  };
}

const MAX_CONTEXT_CHARS = 5000;

/** What the challenge taught, for the model to judge against: the scenario and each stage's worked solution. */
export function challengeText(challenge: Pick<Challenge, "title" | "scenario" | "stages">): string {
  const parts = [`Challenge: ${challenge.title}`, challenge.scenario.setting, ...challenge.stages.map((s) => `${s.title}. ${s.prompt} Solution: ${s.solution}`)];
  return parts.join("\n").slice(0, MAX_CONTEXT_CHARS);
}

/** `limited`: the model was left out because today's allowance was used up, so the quick check marked it. */
export type ExplainOutcome = { ok: true; record: ExplanationRecord; limited?: LimitKind } | { ok: false; message: string };

export async function markChallengeExplanation(
  challenge: Challenge,
  answer: string,
  audience: string,
  providers?: MarkInput["providers"],
): Promise<ExplainOutcome> {
  const outcome = await markExplanation({ spec: explainSpec(challenge), answer, lesson: challengeText(challenge), audience, providers, task: "challenge-explain" });
  if (!outcome.ok) return outcome;
  const { marking } = outcome;
  const record: ExplanationRecord = {
    coverage: coverage(marking.points),
    mode: marking.mode,
    points: marking.points.map((p) => ({ id: p.id, status: p.status, ...(p.evidence ? { evidence: p.evidence } : {}) })),
    incorrect: marking.incorrect.map((i) => ({ text: i.text, correction: i.correction })),
  };
  return { ok: true, record, ...(outcome.limited ? { limited: outcome.limited } : {}) };
}
