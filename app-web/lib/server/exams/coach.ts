import "server-only";
import { analyseSession } from "@/lib/domain/exam-analytics/analyse";
import type { CoachAnalysis, Finding } from "@/lib/domain/exam-analytics/types";
import { copyFor, headline, type FindingCopy, type Headline, type Unit } from "@/lib/domain/exam-analytics/wording";
import type { MasteryMap } from "@/lib/domain/mastery/mastery";
import type { MockSessionOf } from "./mock-store";
import { coachInput } from "./paper";

export interface CoachSubject {
  subjectId: string;
  name: string;
  accent: string;
}

export interface CoachFinding extends Finding {
  copy: FindingCopy;
}

export interface CoachView {
  analysis: CoachAnalysis;
  findings: CoachFinding[];
  headline: Headline;
  unit: Unit;
  subjects: CoachSubject[];
  score: CoachScore;
}

export interface CoachScore {
  value: number;
  max: number;
  target: number | null;
  /** How the target is named in the headline: "your target of 230", "a credit (C6 or better)". */
  targetLabel: string;
  /** Short form beside the meter: "Target 230", "Credit at 25". */
  targetShort: string;
}

export interface CoachOptions {
  subjects: CoachSubject[];
  /** Marks one question in a subject is worth on the score the student sees. */
  weight: (subjectId: string, questions: number) => number;
  mastery: MasteryMap;
  score: CoachScore;
  unit: Unit;
}

/** Everything the Coach tab shows for a finished session, or null while it is still unmarked. */
export function buildCoachView(session: MockSessionOf<string>, opts: CoachOptions): CoachView | null {
  const names = Object.fromEntries(opts.subjects.map((s) => [s.subjectId, s.name]));
  const input = coachInput(session, (subjectId, questions) => ({ name: names[subjectId] ?? subjectId, weight: opts.weight(subjectId, questions) }), opts.mastery);
  if (!input) return null;
  const analysis = analyseSession(input);
  return {
    analysis,
    findings: analysis.findings.map((f) => ({ ...f, copy: copyFor(f, names, analysis.plan) })),
    headline: headline(analysis, opts.score, names, opts.unit),
    unit: opts.unit,
    subjects: opts.subjects,
    score: opts.score,
  };
}
