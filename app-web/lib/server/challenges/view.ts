import "server-only";
import type { Challenge, ChallengeStage } from "@/lib/content/challenge-schema";
import { revealStage, type StageReveal } from "@/lib/domain/challenges/public";
import { stageRecord } from "@/lib/domain/challenges/state";
import type { ActiveChallenge, ExplanationRecord, StageRecord } from "@/lib/domain/challenges/types";
import type { PointStatus } from "@/lib/domain/teach-back/types";
import { getSubtopic } from "@/lib/content/loader";
import { learnHref } from "@/lib/content/navigation";

/**
 * What the challenge page needs to pick up where the student left off. Hints only once opened; answers, solutions
 * and rubric feedback only for settled stages.
 */
export interface StageView {
  record: StageRecord;
  hints: string[];
  reveal: StageReveal | null;
}

export interface ExplanationView {
  coverage: number;
  mode: "quick" | "ai";
  points: Array<{ id: string; text: string; status: PointStatus; evidence?: string }>;
  incorrect: Array<{ text: string; correction: string }>;
}

export interface ChallengeResume {
  stages: Record<string, StageView>;
  explanation: ExplanationView | null;
}

export function stageView(stage: ChallengeStage, record: StageRecord): StageView {
  return { record, hints: stage.hints.slice(0, record.hints), reveal: revealStage(stage, record) };
}

export function explanationView(challenge: Pick<Challenge, "explain">, record: ExplanationRecord): ExplanationView {
  return {
    coverage: record.coverage,
    mode: record.mode,
    incorrect: record.incorrect,
    points: challenge.explain.keyPoints.map((p) => {
      const found = record.points.find((r) => r.id === p.id);
      return { id: p.id, text: p.text, status: found?.status ?? "missing", ...(found?.evidence ? { evidence: found.evidence } : {}) };
    }),
  };
}

export function resumeChallenge(challenge: Challenge, active: ActiveChallenge | undefined): ChallengeResume | null {
  if (!active) return null;
  const stages: Record<string, StageView> = {};
  for (const stage of challenge.stages) stages[stage.id] = stageView(stage, stageRecord(active, stage.id));
  return { stages, explanation: active.explanation ? explanationView(challenge, active.explanation) : null };
}

export interface ConceptLink {
  id: string;
  name: string;
  subjectName: string;
  accent: string;
  href: string;
}

/** The lessons behind a challenge's concepts, for the cards and the closing summary. Unknown ids are skipped. */
export function conceptLinks(ids: readonly string[]): ConceptLink[] {
  return ids.flatMap((id) => {
    const found = getSubtopic(id);
    if (!found) return [];
    const { subject, topic, subtopic } = found;
    return [{ id, name: subtopic.name, subjectName: subject.name, accent: subject.accentColor, href: learnHref(subject, topic, subtopic) }];
  });
}
