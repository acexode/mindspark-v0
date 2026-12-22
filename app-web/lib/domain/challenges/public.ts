import type { Challenge, ChallengeStage } from "@/lib/content/challenge-schema";
import { shortCovered, stageMarks } from "./grade";
import { expectedValue } from "./numeric";
import type { StageRecord } from "./types";
import { familyUnits, formatQuantity, unitFamily, unitLabel, type UnitId } from "./units";

/**
 * What the browser may see. Before a stage is settled: its prompt, the choices, how many hints it has and what it
 * is worth; never the answer, the hints, the rubric or the solution. After it is settled, `revealStage` adds the
 * answer, the solution and the feedback.
 */
export type PublicStage = {
  id: string;
  title: string;
  prompt: string;
  hintCount: number;
  outOf: number;
  conceptIds: string[];
} & (
  | { kind: "numeric"; units: Array<{ id: UnitId; label: string }>; noun: string | null; triesAllowed: number }
  | { kind: "mcq"; options: Array<{ id: string; text: string }> }
  | { kind: "order"; items: Array<{ id: string; text: string }> }
  | { kind: "short"; points: number }
  | { kind: "choice"; options: Array<{ id: string; text: string }>; reasons: Array<{ id: string; text: string }>; pickReasons: number }
);

export interface PublicChallenge {
  id: string;
  level: Challenge["level"];
  title: string;
  summary: string;
  classLevel: string;
  minutes: number;
  scenario: Challenge["scenario"];
  stages: PublicStage[];
  explain: { prompt: string; points: number };
}

/** A small seeded generator, so the shuffled order is the same for everyone and on every reload. */
function seededOrder<T>(items: readonly T[], key: string): T[] {
  let seed = 0;
  for (const ch of key) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const next = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  // Never show the right order as the starting order.
  if (out.every((item, i) => item === items[i])) out.push(out.shift() as T);
  return out;
}

export function displayOrder<T extends { id: string }>(items: readonly T[], key: string): T[] {
  return seededOrder(items, key);
}

export function toPublicStage(stage: ChallengeStage, challengeId: string): PublicStage {
  const base = { id: stage.id, title: stage.title, prompt: stage.prompt, hintCount: stage.hints.length, outOf: stageMarks(stage), conceptIds: stage.conceptIds };
  switch (stage.kind) {
    case "numeric": {
      const ids = stage.units ?? (stage.unit === "count" ? ["count" as const] : familyUnits(unitFamily(stage.unit)));
      return { ...base, kind: "numeric", units: ids.map((id) => ({ id, label: unitLabel(id, stage.noun) })), noun: stage.noun ?? null, triesAllowed: 2 };
    }
    case "mcq":
      return { ...base, kind: "mcq", options: stage.options.map(({ id, text }) => ({ id, text })) };
    case "order":
      return { ...base, kind: "order", items: displayOrder(stage.items, `${challengeId}.${stage.id}`).map(({ id, text }) => ({ id, text })) };
    case "short":
      return { ...base, kind: "short", points: stage.points.length };
    case "choice":
      return { ...base, kind: "choice", options: stage.options.map(({ id, text }) => ({ id, text })), reasons: stage.reasons.map(({ id, text }) => ({ id, text })), pickReasons: stage.pickReasons };
  }
}

export function toPublicChallenge(challenge: Challenge): PublicChallenge {
  const { id, level, title, summary, classLevel, minutes, scenario, stages, explain } = challenge;
  return { id, level, title, summary, classLevel, minutes, scenario, stages: stages.map((s) => toPublicStage(s, id)), explain: { prompt: explain.prompt, points: explain.keyPoints.length } };
}

export type StageReveal = { solution: string } & (
  | { kind: "numeric"; answer: string }
  | { kind: "mcq"; correctOptionId: string }
  | { kind: "order"; correct: string[] }
  | { kind: "short"; points: Array<{ id: string; text: string; covered: boolean; evidence?: string }>; modelAnswer: string }
  | { kind: "choice"; options: Array<{ id: string; score: number; feedback: string }>; reasons: Array<{ id: string; supports: string[] }> }
);

/** The answer and the feedback for a settled stage. Null until it is settled. */
export function revealStage(stage: ChallengeStage, record: StageRecord): StageReveal | null {
  if (!record.settled) return null;
  const solution = stage.solution;
  switch (stage.kind) {
    case "numeric":
      return { kind: "numeric", solution, answer: formatQuantity(expectedValue(stage), stage.unit, stage.noun) };
    case "mcq":
      return { kind: "mcq", solution, correctOptionId: stage.correctOptionId };
    case "order":
      return { kind: "order", solution, correct: stage.items.map((i) => i.id) };
    case "short": {
      const text = record.answer?.kind === "short" ? record.answer.text : "";
      const found = shortCovered(stage, text);
      return {
        kind: "short",
        solution,
        modelAnswer: stage.modelAnswer,
        points: stage.points.map((p) => {
          const hit = found.find((f) => f.id === p.id);
          return { id: p.id, text: p.text, covered: Boolean(hit?.covered), ...(hit?.evidence ? { evidence: hit.evidence } : {}) };
        }),
      };
    }
    case "choice":
      return { kind: "choice", solution, options: stage.options.map(({ id, score, feedback }) => ({ id, score, feedback })), reasons: stage.reasons.map(({ id, supports }) => ({ id, supports })) };
  }
}
