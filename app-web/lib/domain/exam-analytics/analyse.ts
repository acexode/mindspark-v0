import { buildContext } from "./context";
import { avoidableFinding, blanksFinding, changesFinding, skippedStrengthsFinding } from "./findings-answers";
import { fatigueFinding, rushedFinding, sinkIds, sinksFinding } from "./findings-time";
import { timePlan } from "./time-plan";
import { endOf, quarterStats, secondsBetween } from "./timing";
import { EVENT_CAP, type AnalysisInput, type CoachAnalysis, type Finding } from "./types";

export const MAX_FINDINGS = 6;

/** A finding whose questions are mostly already in a higher-ranked one says the same thing twice. */
export const OVERLAP_LIMIT = 0.8;

/**
 * Habits to fix first, biggest marks first, then habits to keep. A finding about (nearly) the same questions as
 * one above it is dropped: five rushed slips in strong topics are one finding, not two.
 */
export function rankFindings(findings: Finding[]): Finding[] {
  const sorted = [...findings].sort((a, b) => (a.tone === b.tone ? b.marksAtStake - a.marksAtStake : a.tone === "fix" ? -1 : 1));
  const kept: Finding[] = [];
  for (const f of sorted) {
    const ids = f.questionIds;
    const covered = ids.filter((q) => kept.some((k) => k.questionIds.includes(q))).length;
    if (ids.length > 0 && covered / ids.length >= OVERLAP_LIMIT) continue;
    kept.push(f);
  }
  return kept.slice(0, MAX_FINDINGS);
}

/**
 * The whole coach analysis of one finished paper. A session without an event trail (from before the trail
 * existed) still gets the findings that need only its answers, and says it has no timing.
 */
export function analyseSession(input: AnalysisInput): CoachAnalysis {
  const ctx = buildContext(input);
  const timed = ctx.hasEvents
    ? [rushedFinding(ctx), changesFinding(ctx), fatigueFinding(ctx), sinksFinding(ctx), avoidableFinding(ctx)]
    : [];
  const findings = [...timed, skippedStrengthsFinding(ctx), blanksFinding(ctx)].filter((f): f is Finding => f !== null);
  return {
    hasEvents: ctx.hasEvents,
    capped: (input.events?.length ?? 0) >= EVENT_CAP,
    secondsAllowed: Math.round(secondsBetween(input.startedAt, input.deadline)),
    secondsUsed: Math.round(secondsBetween(input.startedAt, endOf(input))),
    spans: ctx.spans,
    sections: ctx.sections,
    quarters: ctx.hasEvents ? quarterStats(input, ctx.answeredAt) : [],
    findings: rankFindings(findings),
    plan: ctx.hasEvents ? timePlan(ctx) : null,
    sinkIds: ctx.hasEvents ? sinkIds(ctx) : [],
  };
}
