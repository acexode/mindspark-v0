import "server-only";
import type { PublicQuestion } from "@/lib/content/schema";
import { toPublicQuestion } from "@/lib/content/schema";
import { checkScore } from "@/lib/domain/misconceptions/check";
import { followUpDue, RIGHTS_TO_RESOLVE } from "@/lib/domain/misconceptions/followup";
import { groupPatterns } from "@/lib/domain/misconceptions/summary";
import type { MisconceptionState, MisconceptionStatus } from "@/lib/domain/misconceptions/types";
import { localDate } from "@/lib/domain/student/activity";
import type { StudentProfile } from "@/lib/domain/student/types";
import { getQuestionById } from "@/lib/content/loader";
import { getMisconception } from "./catalogue";
import {
  agendaFor,
  canCheck,
  fixItQuestions,
  followUpQuestion,
  patternsOf,
  patternSummary,
  remedyLessons,
  remedyWalkthrough,
  type PatternSummary,
  type RemedyLesson,
} from "./service";

const short = (day: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));

export type PatternTone = "watch" | "work" | "done" | "due";

export interface PatternRow extends PatternSummary {
  status: MisconceptionStatus;
  /** One short line about where it stands: "Follow-up on 8 Jan". */
  tag: string;
  tone: PatternTone;
}

function tagFor(state: MisconceptionState, today: string): { tag: string; tone: PatternTone } {
  switch (state.status) {
    case "suspected":
      return { tag: "Three quick questions waiting", tone: "watch" };
    case "checking": {
      const score = checkScore(state);
      return { tag: `Check started · ${score.answered} of ${score.total} answered`, tone: "watch" };
    }
    case "confirmed":
      if (followUpDue(state, today)) return { tag: "Follow-up due today", tone: "due" };
      if (!state.guidedOn) return { tag: "Fix ready to work through", tone: "work" };
      return {
        tag: state.rightInARow === 1 ? `1 of ${RIGHTS_TO_RESOLVE} follow-ups right · next on ${short(state.nextCheckOn!)}` : `Follow-up on ${short(state.nextCheckOn!)}`,
        tone: "work",
      };
    case "resolved":
      return { tag: `Put right on ${short(state.since)}`, tone: "done" };
    default:
      return { tag: "", tone: "watch" };
  }
}

export interface PatternsView {
  today: string;
  suspected: PatternRow[];
  confirmed: PatternRow[];
  resolved: PatternRow[];
  /** The most urgent thing to do, for the hero. */
  next: ReturnType<typeof agendaFor>[number] | null;
}

export function buildPatternsView(profile: StudentProfile, today = localDate()): PatternsView {
  const map = patternsOf(profile);
  const groups = groupPatterns(map);
  const rows = (ids: string[]) =>
    ids.flatMap((id) => {
      const misconception = getMisconception(id);
      return misconception ? [{ ...patternSummary(misconception), status: map[id]!.status, ...tagFor(map[id]!, today) }] : [];
    });
  return { today, suspected: rows(groups.suspected), confirmed: rows(groups.confirmed), resolved: rows(groups.resolved), next: agendaFor(profile, today)[0] ?? null };
}

/** How many patterns need something from the student today: the tab's count. */
export function patternsNeedingWork(profile: StudentProfile, today = localDate()): number {
  return agendaFor(profile, today).length;
}

export interface PatternView extends PatternSummary {
  state: MisconceptionState;
  /** Suspected: whether the bank has enough questions to check it yet. */
  checkable: boolean;
  today: string;
  followUpDue: boolean;
  /** Confirmed only: the fix-it pathway. */
  fix: { lessons: RemedyLesson[]; example: ReturnType<typeof remedyWalkthrough>; questions: PublicQuestion[]; subtopicId: string } | null;
}

/** One pattern for its page; null when the student has no visible status for it (a single slip is not shown). */
export function buildPatternView(profile: StudentProfile, id: string, today = localDate()): PatternView | null {
  const misconception = getMisconception(id);
  const state = patternsOf(profile)[id];
  if (!misconception || !state || state.status === "noticed") return null;
  const fix =
    state.status === "confirmed" || state.status === "resolved"
      ? {
          lessons: remedyLessons(misconception),
          example: remedyWalkthrough(misconception),
          questions: state.status === "confirmed" ? fixItQuestions(profile, misconception, state) : [],
          subtopicId: misconception.subtopicIds[0]!,
        }
      : null;
  return { ...patternSummary(misconception), state, today, checkable: canCheck(profile, misconception, state), followUpDue: followUpDue(state, today), fix };
}

/** What the check page asks: the check's remaining questions, or today's one follow-up. */
export function buildCheckView(
  profile: StudentProfile,
  id: string,
  today = localDate(),
): { mode: "start" | "check" | "follow-up"; pattern: PatternSummary; questions: PublicQuestion[]; answered: number; total: number } | null {
  const misconception = getMisconception(id);
  const state = patternsOf(profile)[id];
  if (!misconception || !state) return null;
  const pattern = patternSummary(misconception);
  if (state.status === "suspected") return { mode: "start", pattern, questions: [], answered: 0, total: 3 };
  if (state.status === "checking" && state.check) {
    const done = new Set(state.check.answers.map((a) => a.q));
    const questions = state.check.questionIds.filter((q) => !done.has(q)).flatMap((q) => {
      const question = getQuestionById(q);
      return question ? [toPublicQuestion(question)] : [];
    });
    return { mode: "check", pattern, questions, answered: done.size, total: state.check.questionIds.length };
  }
  if (followUpDue(state, today)) {
    const question = followUpQuestion(profile, misconception, state);
    return question ? { mode: "follow-up", pattern, questions: [toPublicQuestion(question)], answered: 0, total: 1 } : null;
  }
  return null;
}
