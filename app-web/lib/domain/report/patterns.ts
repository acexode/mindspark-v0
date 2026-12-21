import type { MisconceptionMap } from "@/lib/domain/misconceptions/types";
import { reportPatterns } from "@/lib/domain/misconceptions/summary";
import type { Audience } from "./types";

/** What the report says about mistake patterns (plan 3.2): counts and names only, never the questions or the hits. */
export interface PatternsReport {
  /** Confirmed patterns being worked on, by name; at most three, newest first. */
  working: string[];
  workingCount: number;
  resolved: number;
}

const SHOWN = 3;

/** Null when nothing has been confirmed or put right, so the section stays off the page. A suspicion is never shown. */
export function patternsSummary(map: MisconceptionMap, nameOf: (id: string) => string | null): PatternsReport | null {
  const { working, resolved } = reportPatterns(map);
  const names = working.flatMap((id) => nameOf(id) ?? []);
  if (names.length === 0 && resolved === 0) return null;
  return { working: names.slice(0, SHOWN), workingCount: names.length, resolved };
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "Patterns we're working on" for the student; "Common mistakes being corrected" for a parent. */
export function patternsWords(report: PatternsReport, audience: Audience, studentName: string): { title: string; line: string } {
  const parent = audience === "parent";
  const who = parent ? studentName.trim() || "The student" : "You";
  const parts: string[] = [];
  if (report.workingCount > 0) {
    parts.push(parent ? `${who} is correcting ${count(report.workingCount, "common mistake", "common mistakes")}` : `You are fixing ${count(report.workingCount, "pattern", "patterns")}`);
  }
  if (report.resolved > 0) {
    const verb = parent ? "has" : "have";
    parts.push(`${parts.length > 0 ? `and ${verb}` : `${who} ${verb}`} put ${report.resolved} right for good`);
  }
  return { title: parent ? "Common mistakes being corrected" : "Patterns we're working on", line: `${parts.join(", ")}.` };
}
