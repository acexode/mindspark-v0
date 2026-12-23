import { getRecord, type MasteryMap } from "@/lib/domain/mastery/mastery";
import type { RecommendationCandidate } from "@/lib/domain/recommendations/recommend";
import { daysBetween } from "./dates";
import type { PlannerSubject, SlotKind } from "./types";

/**
 * How much of the week each subject gets, and in what order its subtopics come up.
 * Builds on the same mastery thresholds as `recommendNext`: under 40% is repaired first,
 * under 65% is practised, untouched subtopics are learned in curriculum order.
 */

export type Phase = "build" | "strengthen" | "final";

export interface QueueItem {
  kind: SlotKind;
  /** Null for a whole-subject quiz. */
  candidate: RecommendationCandidate | null;
  reason: string;
}

const REVISE_BELOW = 40;
const PRACTISE_BELOW = 65;
const REVIEW_AFTER_DAYS = 10;
/** Exam urgency ramps up over the last eight weeks. */
const URGENCY_WINDOW_DAYS = 56;
const QUIZ_WITHIN_DAYS = 21;

export function phaseFor(daysToExam: number | null): Phase {
  if (daysToExam === null || daysToExam > 42) return "build";
  return daysToExam > 10 ? "strengthen" : "final";
}

export function averageMastery(subject: PlannerSubject, mastery: MasteryMap): number {
  const ahead = subject.candidates.filter((c) => !subject.placedPast?.has(c.subtopicId));
  if (ahead.length === 0) return 0;
  const total = ahead.reduce((sum, c) => sum + getRecord(mastery, c.subtopicId).score, 0);
  return Math.round(total / ahead.length);
}

/** Weaker subjects and nearer exams get more time; a strong subject never drops to nothing. */
export function subjectWeight(average: number, daysToExam: number | null): number {
  const need = 0.2 + Math.max(0.1, 1 - average / 100);
  const urgency = daysToExam === null ? 1 : 1 + 2 * Math.min(1, Math.max(0, (URGENCY_WINDOW_DAYS - daysToExam) / URGENCY_WINDOW_DAYS));
  return need * urgency;
}

export function shareReason(input: {
  slots: number;
  average: number;
  attempted: boolean;
  weakest: boolean;
  daysToExam: number | null;
  /** Every subject shares one exam date, which the page already shows: leave it out. */
  sharedExam?: boolean;
  /** From the GPA page: why this course gets more (or less) time for the CGPA. */
  priorityNote?: string;
}): string {
  const sessions = `${input.slots} session${input.slots === 1 ? "" : "s"}`;
  const mastery = !input.attempted
    ? "you have not started it yet"
    : input.weakest
      ? `${input.average}% average mastery, your weakest subject`
      : `${input.average}% average mastery`;
  const exam =
    input.daysToExam === null || input.sharedExam
      ? ""
      : input.daysToExam <= URGENCY_WINDOW_DAYS
        ? `; exam in ${input.daysToExam} day${input.daysToExam === 1 ? "" : "s"}, so it gets extra time`
        : input.daysToExam <= 70
          ? `; exam in ${input.daysToExam} days`
          : `; exam in ${Math.round(input.daysToExam / 7)} weeks`;
  return `${sessions}: ${mastery}${exam}.${input.priorityNote ? ` ${input.priorityNote}` : ""}`;
}

const PATTERNS: Record<Phase, Array<"learn" | "repair" | "review">> = {
  build: ["learn", "repair", "learn", "repair", "review"],
  strengthen: ["repair", "learn", "repair", "review"],
  final: ["repair", "review", "repair", "learn"],
};

/**
 * The next `count` things to do in one subject, alternating new material with repair
 * in a mix that shifts toward repair and review as the exam gets close.
 */
export function subjectQueue(input: {
  subject: PlannerSubject;
  mastery: MasteryMap;
  today: string;
  daysToExam: number | null;
  count: number;
  /** Subtopics already planned or marked today: offered again only when nothing else is open. */
  exclude?: ReadonlySet<string>;
}): QueueItem[] {
  const { subject, mastery, today, daysToExam, count } = input;
  if (count <= 0) return [];
  const exclude = input.exclude ?? new Set<string>();
  const usable = subject.candidates.filter((c) => !exclude.has(c.subtopicId));
  const record = (c: RecommendationCandidate) => getRecord(mastery, c.subtopicId);
  // A right guess or a confident miss asked for this subtopic back early (mastery.ts, `returnBy`).
  const returnDue = (c: RecommendationCandidate) => {
    const by = record(c).returnBy;
    return by !== undefined && by <= today;
  };
  const daysSince = (c: RecommendationCandidate) => {
    const at = record(c).lastPractisedAt;
    return at ? daysBetween(at.slice(0, 10), today) : 0;
  };

  const pools = {
    repair: usable
      .filter((c) => c.questionCount > 0 && record(c).evidenceCount > 0 && record(c).score < PRACTISE_BELOW)
      .sort((a, b) => record(a).score - record(b).score),
    learn: usable.filter((c) => c.hasLesson && record(c).evidenceCount === 0 && !subject.placedPast?.has(c.subtopicId)),
    review: usable
      .filter((c) => c.questionCount > 0 && record(c).score >= PRACTISE_BELOW && (daysSince(c) >= REVIEW_AFTER_DAYS || returnDue(c)))
      .sort((a, b) => Number(returnDue(b)) - Number(returnDue(a)) || daysSince(b) - daysSince(a)),
  };
  const planned = new Set<string>();
  const causeOf = (c: RecommendationCandidate) => {
    const found = subject.rootCauses?.[c.subtopicId];
    const target = found && usable.find((u) => u.subtopicId === found.subtopicId);
    if (!found || !target || planned.has(target.subtopicId)) return null;
    planned.add(target.subtopicId);
    return { candidate: target, reason: found.reason };
  };
  const phase = phaseFor(daysToExam);
  const pattern = PATTERNS[phase];
  const quizDue = daysToExam !== null && daysToExam <= QUIZ_WITHIN_DAYS;

  const items: QueueItem[] = [];
  for (let i = 0; items.length < count; i++) {
    if (quizDue && items.length % 5 === 4) {
      items.push({
        kind: "quiz",
        candidate: null,
        reason: `Your ${subject.name} exam is in ${daysToExam} day${daysToExam === 1 ? "" : "s"}. A timed quiz shows what has stuck.`,
      });
      continue;
    }
    const want = pattern[i % pattern.length];
    const order = [want, ...(["repair", "learn", "review"] as const).filter((p) => p !== want)];
    const from = order.find((p) => pools[p].length > 0);
    if (!from) break;
    const candidate = pools[from].shift()!;
    // A stuck subtopic with a weaker one behind it: plan the one behind it first (knowledge graph root cause).
    const cause = from === "repair" && items.length < count - 1 ? causeOf(candidate) : null;
    if (cause) {
      for (const pool of Object.values(pools)) {
        const at = pool.findIndex((c) => c.subtopicId === cause.candidate.subtopicId);
        if (at >= 0) pool.splice(at, 1);
      }
      items.push({
        kind: record(cause.candidate).evidenceCount > 0 ? "revise" : "learn",
        candidate: cause.candidate,
        reason: `Before ${candidate.subtopicName}: ${cause.reason}`,
      });
    }
    items.push(describe(from, candidate, subject.name, phase, record(candidate).score, daysSince(candidate), returnDue(candidate)));
  }

  // Little left that is new or weak (a sequential learner has only a few subtopics open): go round
  // the open subtopics again, weakest first. Practising something twice in a week is still worth it.
  if (items.length < count) {
    const practisable = subject.candidates.filter((c) => c.questionCount > 0);
    const ahead = practisable.filter((c) => !subject.placedPast?.has(c.subtopicId));
    const fallback = (ahead.length > 0 ? ahead : practisable).sort((a, b) => record(a).score - record(b).score);
    for (let i = 0; items.length < count && fallback.length > 0; i++) {
      const candidate = fallback[i % fallback.length];
      items.push({
        kind: "practise",
        candidate,
        reason: `Few new ${subject.name} subtopics are open yet, so this is another round on ${candidate.subtopicName} (${record(candidate).score}%). Each round firms it up.`,
      });
    }
  }
  return items;
}

function describe(
  pool: "learn" | "repair" | "review",
  c: RecommendationCandidate,
  subjectName: string,
  phase: Phase,
  score: number,
  daysSince: number,
  returnDue = false,
): QueueItem {
  if (pool === "learn") {
    return {
      kind: "learn",
      candidate: c,
      reason:
        phase === "build"
          ? `Next in your ${subjectName} sequence, and you have not opened it yet.`
          : `Not covered yet, and ${c.topicName} can come up in the exam.`,
    };
  }
  if (pool === "review" && returnDue) {
    return {
      kind: "review",
      candidate: c,
      reason: `You are on ${score}% here, but a recent answer was a guess or a surprise miss. A quick check shows what really stuck.`,
    };
  }
  if (pool === "review") {
    return {
      kind: "review",
      candidate: c,
      reason: `You knew this well (${score}%) but last practised it ${daysSince} days ago. A quick review keeps it fresh.`,
    };
  }
  return score < REVISE_BELOW
    ? { kind: "revise", candidate: c, reason: `You are on ${score}% here, one of your weakest spots in ${subjectName}. A short practice set will lift it.` }
    : { kind: "practise", candidate: c, reason: `You have started this (${score}%). Practice is what turns it into mastery.` };
}

export function slotHref(kind: SlotKind, c: RecommendationCandidate | null, subjectSlug: string): string {
  if (!c) return `/quiz/${subjectSlug}/subject`;
  if (kind === "learn") return `/learn/${c.subjectSlug}/${c.topicSlug}/${c.subtopicSlug}`;
  return `/practice/${c.subjectSlug}/${c.topicSlug}?subtopic=${c.subtopicSlug}`;
}
