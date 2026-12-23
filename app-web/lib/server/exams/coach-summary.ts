import "server-only";
import { COACH_SUMMARY_VERSION, summaryPrompt, summarySchema, summarySystem, type StoredCoachSummary, type SummaryFacts } from "@/lib/domain/exam-analytics/summary";
import type { TrendReading } from "@/lib/domain/exam-analytics/trend";
import { formatMarks } from "@/lib/domain/exam-analytics/wording";
import { runStructuredTask, type StructuredTask } from "@/lib/server/ai/structured";
import type { CoachView } from "./coach";

const mins = (s: number) => Math.round(s / 60);

/** The findings, as the code already worded them: all the model ever sees of the paper. */
export function summaryFacts(view: CoachView, paper: string, trend: TrendReading | null): SummaryFacts {
  const { analysis, score } = view;
  return {
    paper,
    headline: view.headline.line,
    score: `Score: ${formatMarks(score.value)} of ${score.max}.${score.target === null ? "" : ` Aim: ${score.targetShort}.`}`,
    time: analysis.hasEvents ? `Time: ${mins(analysis.secondsUsed)} of ${mins(analysis.secondsAllowed)} minutes used.` : null,
    findings: view.findings.map((f) => ({ kind: f.kind, title: f.copy.title, body: f.copy.body, action: f.copy.action, keep: f.tone === "keep" })),
    trend: trend?.enough ? trend.lines : [],
  };
}

export const isCurrentSummary = (s: StoredCoachSummary | undefined): s is StoredCoachSummary => s?.version === COACH_SUMMARY_VERSION;

/**
 * One paragraph from the online model (the local one only if no online model answers). Null when no model can
 * write one that passes the number check; the templated headline is the coach's own words either way.
 */
export async function writeCoachSummary(facts: SummaryFacts, providers?: StructuredTask<unknown>["providers"]): Promise<StoredCoachSummary | null> {
  const result = await runStructuredTask({
    task: "coach-summary",
    schema: summarySchema(facts),
    system: summarySystem(),
    prompt: summaryPrompt(facts),
    order: "online-first",
    maxTokens: 400,
    tier: "careful",
    temperature: 0.2,
    providers,
  });
  if (!result.ok) return null;
  return { text: result.value.summary.trim(), version: COACH_SUMMARY_VERSION, source: result.source, writtenAt: new Date().toISOString() };
}
