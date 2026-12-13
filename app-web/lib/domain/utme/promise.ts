import { addDays } from "./evidence";
import type { MockSummary, UtmeState } from "./types";

export type PromiseState = "not-started" | "building" | "on-track" | "at-risk";

export interface PromiseStatus {
  state: PromiseState;
  /** Share of assigned plan questions done over the last 28 days, 0–1, or null before any plan day. */
  completion: number | null;
  /** Scores of the last two full mocks, newest first. */
  lastTwo: number[];
  message: string;
}

const WINDOW_DAYS = 28;
const REQUIRED_COMPLETION = 0.8;

/**
 * The 210+ promise is conditional: keep up with the plan and score 210+ on the last two full mocks.
 * This says honestly where the student stands against both conditions.
 */
export function promiseStatus(state: Pick<UtmeState, "mocks" | "planDays">, today: string, promiseTotal = 210): PromiseStatus {
  const since = addDays(today, -WINDOW_DAYS);
  const days = Object.entries(state.planDays).filter(([date, d]) => date > since && date <= today && d.assigned > 0);
  const assigned = days.reduce((n, [, d]) => n + d.assigned, 0);
  const completion = assigned > 0 ? days.reduce((n, [, d]) => n + Math.min(d.done, d.assigned), 0) / assigned : null;

  const lastTwo = fullMocks(state.mocks).slice(0, 2).map((m) => m.score);
  const pct = completion === null ? null : Math.round(completion * 100);
  const planOk = completion !== null && completion >= REQUIRED_COMPLETION;

  if (lastTwo.length === 0 && completion === null) {
    return { state: "not-started", completion, lastTwo, message: `Follow your plan and score ${promiseTotal}+ on two full mocks in a row to be on track for ${promiseTotal}+.` };
  }
  if (lastTwo.length === 2 && lastTwo.every((s) => s >= promiseTotal) && planOk) {
    return { state: "on-track", completion, lastTwo, message: `On track for ${promiseTotal}+. Your last two mocks were ${lastTwo[1]} and ${lastTwo[0]}, and you have done ${pct}% of your plan.` };
  }
  if (lastTwo.length === 2 && (lastTwo.some((s) => s < promiseTotal - 30) || (completion !== null && completion < 0.5))) {
    const why = lastTwo.some((s) => s < promiseTotal - 30) ? `your last two mocks were ${lastTwo[1]} and ${lastTwo[0]}` : `you have done ${pct}% of your plan`;
    return { state: "at-risk", completion, lastTwo, message: `Not on track yet: ${why}. Keep to the daily set; it is built around the marks you are missing.` };
  }

  const needs: string[] = [];
  if (!planOk) needs.push(`keep your plan above 80% (now ${pct ?? 0}%)`);
  const mocksNeeded = 2 - lastTwo.filter((s) => s >= promiseTotal).length;
  if (lastTwo.length < 2 || lastTwo.some((s) => s < promiseTotal)) needs.push(`score ${promiseTotal}+ on ${mocksNeeded === 1 ? "one more full mock" : "two full mocks in a row"}`);
  return { state: "building", completion, lastTwo, message: `To be on track: ${needs.join(" and ")}.` };
}

export function fullMocks(mocks: MockSummary[]): MockSummary[] {
  return mocks.filter((m) => m.kind === "full").sort((a, b) => b.at.localeCompare(a.at));
}
