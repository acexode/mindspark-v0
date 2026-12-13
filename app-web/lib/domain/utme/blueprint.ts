import type { UtmeExamSubject, UtmeSyllabus } from "@/lib/content/utme-schema";
import { apportion, shuffled, type Rng } from "./random";
import type { QuestionRef } from "./types";

/**
 * How much each syllabus line counts. Subjects with fixed parts (Use of English) take the
 * part sizes; the rest take past-paper frequency, smoothed so an unseen line still appears.
 */
export function lineWeights(subject: UtmeExamSubject, syllabus: UtmeSyllabus): Record<string, number> {
  const weights: Record<string, number> = {};
  if (subject.parts) {
    for (const part of subject.parts) for (const id of part.lineIds) weights[id] = part.count / part.lineIds.length;
    return weights;
  }
  for (const section of syllabus.sections) for (const line of section.lines) weights[line.id] = line.pastPaperCount + 1;
  return weights;
}

/** A mock uses only questions shaped like today's exam: four options. */
export function isMockEligible(q: Pick<QuestionRef, "optionCount">): boolean {
  return q.optionCount === 4;
}

export interface PaperRequest {
  subject: UtmeExamSubject;
  syllabus: UtmeSyllabus;
  /** Every question that belongs to this subject's syllabus lines. */
  pool: QuestionRef[];
  /** Defaults to the subject's exam question count. */
  count?: number;
  answered: ReadonlySet<string>;
  rng: Rng;
  /** Diagnostic papers lean to difficulty 1–2 so they measure, not discourage. */
  gentle?: boolean;
}

export interface Paper {
  questionIds: string[];
  /** Parts or lines that had too few questions; the gap was filled from elsewhere in the subject. */
  shortfall: Array<{ label: string; missing: number }>;
}

/**
 * Builds one subject's paper. Fixed parts are honoured where the bank allows; otherwise lines get
 * questions in proportion to their weight. Unanswered questions come first, and questions sharing
 * a passage stay together.
 */
export function buildPaper(req: PaperRequest): Paper {
  const count = req.count ?? req.subject.questionCount;
  const eligible = req.pool.filter(isMockEligible);
  const used = new Set<string>();
  const picked: string[] = [];
  const shortfall: Paper["shortfall"] = [];

  const take = (candidates: QuestionRef[], n: number): number => {
    const groups = groupByPassage(order(candidates.filter((q) => !used.has(q.id)), req));
    let got = 0;
    for (const group of groups) {
      if (got >= n) break;
      for (const q of group.slice(0, n - got)) {
        used.add(q.id);
        picked.push(q.id);
        got++;
      }
    }
    return got;
  };

  const targets = req.subject.parts
    ? scaleParts(req.subject.parts, count).map((p) => ({ label: p.label, lineIds: new Set(p.lineIds), n: p.count }))
    : Object.entries(apportion(weightsWithQuestions(req, eligible), count)).map(([lineId, n]) => ({
        label: lineTitle(req.syllabus, lineId),
        lineIds: new Set([lineId]),
        n,
      }));

  for (const target of targets) {
    const got = take(eligible.filter((q) => target.lineIds.has(q.lineId)), target.n);
    if (got < target.n) shortfall.push({ label: target.label, missing: target.n - got });
  }

  const missing = count - picked.length;
  if (missing > 0) take(eligible, missing);

  return { questionIds: picked, shortfall };
}

function weightsWithQuestions(req: PaperRequest, eligible: QuestionRef[]): Record<string, number> {
  const withQuestions = new Set(eligible.map((q) => q.lineId));
  const all = lineWeights(req.subject, req.syllabus);
  return Object.fromEntries(Object.entries(all).filter(([id]) => withQuestions.has(id)));
}

/** Shrinks fixed parts proportionally for shorter papers (a diagnostic), keeping every part if it fits. */
export function scaleParts<P extends { count: number }>(parts: P[], count: number): P[] {
  const full = parts.reduce((n, p) => n + p.count, 0);
  if (count === full) return parts;
  const share = apportion(Object.fromEntries(parts.map((p, i) => [String(i), p.count])), count);
  return parts.map((p, i) => ({ ...p, count: share[String(i)] ?? 0 })).filter((p) => p.count > 0);
}

function order(candidates: QuestionRef[], req: PaperRequest): QuestionRef[] {
  const mixed = shuffled(candidates, req.rng);
  return mixed.sort((a, b) => {
    const seen = Number(req.answered.has(a.id)) - Number(req.answered.has(b.id));
    if (seen !== 0) return seen;
    if (!req.gentle) return 0;
    return Number(a.difficulty === 3) - Number(b.difficulty === 3);
  });
}

function groupByPassage(questions: QuestionRef[]): QuestionRef[][] {
  const groups: QuestionRef[][] = [];
  const byPassage = new Map<string, QuestionRef[]>();
  for (const q of questions) {
    if (!q.passageId) {
      groups.push([q]);
      continue;
    }
    const group = byPassage.get(q.passageId);
    if (group) group.push(q);
    else {
      const fresh = [q];
      byPassage.set(q.passageId, fresh);
      groups.push(fresh);
    }
  }
  // A passage's questions are numbered in reading order (cloze gap 1, 2, 3…); keep that order.
  for (const group of byPassage.values()) group.sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true }));
  return groups;
}

function lineTitle(syllabus: UtmeSyllabus, lineId: string): string {
  for (const section of syllabus.sections) {
    const line = section.lines.find((l) => l.id === lineId);
    if (line) return line.title;
  }
  return lineId;
}
