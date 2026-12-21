import { daysBetween } from "@/lib/domain/planner/dates";
import type { LearningMemory } from "./types";

/** Home greets a returning student after this many days away. Sooner than that, the plan already says what is next. */
export const WELCOME_AFTER_DAYS = 3;

export interface WelcomeBack {
  daysAway: number;
  subtopicId: string;
  subtopicName: string;
  /** yyyy-mm-dd of the session, so a dismissal can name it. */
  on: string;
  /** "5 days ago", "last week". */
  ago: string;
  /** "Last time, 5 days ago, you worked on Linear equations." */
  line: string;
  /** "One thing that tripped you up: losing or flipping a minus sign." Absent when nothing was tricky. */
  tricky?: string;
}

function ago(days: number): string {
  if (days < 7) return `${days} days ago`;
  if (days < 14) return "last week";
  if (days < 60) return `${Math.floor(days / 7)} weeks ago`;
  return "a while ago";
}

/**
 * The Home card for a student back after a break: last session's subtopic and what was tricky, in words built
 * here. Null when they studied in the last few days, or when last session's note was removed from memory.
 */
export function welcomeBack(memory: LearningMemory, today: string): WelcomeBack | null {
  const last = memory.lastSession;
  if (!last) return null;
  const daysAway = daysBetween(last.on, today);
  if (daysAway < WELCOME_AFTER_DAYS) return null;
  return {
    daysAway,
    subtopicId: last.subtopicId,
    subtopicName: last.name,
    on: last.on,
    ago: ago(daysAway),
    line: `Last time, ${ago(daysAway)}, you worked on ${last.name}.`,
    ...(last.tricky ? { tricky: `What tripped you up: ${last.tricky}.` } : {}),
  };
}
