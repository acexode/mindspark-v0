import { classLevelName } from "@/lib/domain/classes/labels";
import { SECONDARY_CLASS_LEVELS } from "@/lib/domain/student/types";
import type { SchoolTerm, TermScore } from "./types";

/** School term results: averages, the trend from term to term, and each subject's change. */

const TERM_NAMES = ["First", "Second", "Third"] as const;

export function termLabel(t: Pick<SchoolTerm, "classLevel" | "term">): string {
  return `${classLevelName(t.classLevel)} ${TERM_NAMES[t.term - 1]} term`;
}

export function termShortLabel(t: Pick<SchoolTerm, "classLevel" | "term">): string {
  return `${classLevelName(t.classLevel)} T${t.term}`;
}

function classIndex(level: string): number {
  const i = (SECONDARY_CLASS_LEVELS as readonly string[]).indexOf(level);
  return i < 0 ? 99 : i;
}

/** Oldest first. */
export function sortTerms<T extends Pick<SchoolTerm, "classLevel" | "term">>(terms: readonly T[]): T[] {
  return [...terms].sort((a, b) => classIndex(a.classLevel) - classIndex(b.classLevel) || a.term - b.term);
}

/** One decimal place, or null for a term with no scores. */
export function termAverage(results: readonly TermScore[]): number | null {
  const scores = results.flatMap((r) => (r.score === null ? [] : [r.score]));
  if (scores.length === 0) return null;
  const total = scores.reduce((n, s) => n + s, 0);
  return Math.round((total / scores.length) * 10) / 10;
}

/** Subjects are matched by id when both have one, otherwise by name (case and spacing ignored). */
export function sameSubject(a: TermScore, b: TermScore): boolean {
  if (a.subjectId && b.subjectId) return a.subjectId === b.subjectId;
  return a.name.trim().toLowerCase().replace(/\s+/g, " ") === b.name.trim().toLowerCase().replace(/\s+/g, " ");
}

export interface TermPoint {
  termId: string;
  label: string;
  short: string;
  average: number | null;
  /** Change in average from the previous term with scores, or null for the first. */
  change: number | null;
}

export function termTrend(terms: readonly SchoolTerm[]): TermPoint[] {
  let previous: number | null = null;
  return sortTerms(terms).map((t) => {
    const average = termAverage(t.results);
    const change = average !== null && previous !== null ? Math.round((average - previous) * 10) / 10 : null;
    if (average !== null) previous = average;
    return { termId: t.id, label: termLabel(t), short: termShortLabel(t), average, change };
  });
}

export interface SubjectLine {
  key: string;
  subjectId?: string;
  name: string;
  /** Scores oldest first, one per term that has the subject. */
  scores: Array<{ termId: string; score: number }>;
  latest: number;
  /** Latest minus the score before it, or null with only one. */
  change: number | null;
}

/** Each subject's scores across terms, with the latest change. Ordered by latest score, highest first. */
export function subjectLines(terms: readonly SchoolTerm[]): SubjectLine[] {
  const lines: SubjectLine[] = [];
  for (const term of sortTerms(terms)) {
    for (const r of term.results) {
      if (r.score === null) continue;
      const score = r.score;
      let line = lines.find((l) => sameSubject({ name: l.name, subjectId: l.subjectId, score: 0 }, r));
      if (!line) {
        line = { key: r.subjectId ?? r.name.trim().toLowerCase(), subjectId: r.subjectId, name: r.name.trim(), scores: [], latest: score, change: null };
        lines.push(line);
      }
      line.scores.push({ termId: term.id, score });
    }
  }
  for (const line of lines) {
    const n = line.scores.length;
    line.latest = line.scores[n - 1].score;
    line.change = n > 1 ? line.scores[n - 1].score - line.scores[n - 2].score : null;
  }
  return lines.sort((a, b) => b.latest - a.latest || a.name.localeCompare(b.name));
}

/** A short, honest sentence about the latest term. */
export function trendSentence(points: readonly TermPoint[]): string {
  const withScores = points.filter((p) => p.average !== null);
  const last = withScores.at(-1);
  if (!last) return "Add a term's scores to see your average.";
  if (last.change === null) return `${last.label}: an average of ${last.average}%. Add the next term to see your trend.`;
  if (Math.abs(last.change) < 1) return `${last.label}: ${last.average}%, about the same as the term before.`;
  return last.change > 0
    ? `${last.label}: ${last.average}%, up ${last.change} points on the term before.`
    : `${last.label}: ${last.average}%, down ${Math.abs(last.change)} points on the term before.`;
}
