import { buildContext } from "./context";
import { avoidableFinding, blanksFinding, changesFinding, skippedStrengthsFinding } from "./findings-answers";
import { fatigueFinding, rushedFinding, sinkIds, sinksFinding } from "./findings-time";
import { timePlan } from "./time-plan";
import { endOf, quarterStats, secondsBetween } from "./timing";
import { EVENT_CAP, type AnalysisInput, type CoachAnalysis, type Finding } from "./types";

export const MAX_FINDINGS = 6;

/** Biggest marks first; at equal marks a habit to fix comes before one to keep. */
export function rankFindings(findings: Finding[]): Finding[] {
  return [...findings].sort((a, b) => b.marksAtStake - a.marksAtStake || (a.tone === b.tone ? 0 : a.tone === "fix" ? -1 : 1)).slice(0, MAX_FINDINGS);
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
