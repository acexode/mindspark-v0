import type { ActivityLog } from "@/lib/domain/student/activity";
import type { FocusTopic, ReportActivity } from "./types";

const DAY_MS = 86_400_000;
const utc = (date: string) => Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)));
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Fewer answers than this and a report is a sketch, not a picture; the page says so. */
export const THIN_EVIDENCE = 20;

export type Evidence = "none" | "thin" | "enough";

export function evidenceLevel(answered: number): Evidence {
  if (answered <= 0) return "none";
  return answered < THIN_EVIDENCE ? "thin" : "enough";
}

/** The last 30 days, and the four weeks that make them up (oldest first, the last ending today). */
export function activitySummary(log: ActivityLog | undefined, today: string): ReportActivity {
  const end = utc(today);
  let activeDays = 0;
  let answered = 0;
  let correct = 0;
  for (let i = 0; i < 30; i += 1) {
    const day = log?.[iso(end - i * DAY_MS)];
    if (!day) continue;
    if (day.answered > 0 || day.lessons > 0) activeDays += 1;
    answered += day.answered;
    correct += day.correct;
  }

  const weeks = [3, 2, 1, 0].map((back) => {
    let sum = 0;
    for (let d = 0; d < 7; d += 1) sum += log?.[iso(end - (back * 7 + d) * DAY_MS)]?.answered ?? 0;
    return { label: back === 0 ? "This week" : back === 1 ? "Last week" : `${back} weeks ago`, answered: sum };
  });

  return { activeDays, answered, accuracy: answered > 0 ? Math.round((correct / answered) * 100) : null, weeks };
}

export interface FocusCandidate extends FocusTopic {
  /** Subtopics in the topic the student has actually answered. */
  practised: number;
}

const FOCUS_BELOW = 65;
const MAX_PER_SUBJECT = 2;

/**
 * Topics to work on next: started, below "proficient", lowest first, and spread across subjects so one
 * weak subject does not fill the list. Untouched topics are not weak, they are unstarted.
 */
export function pickFocusTopics(candidates: FocusCandidate[], limit = 5): FocusTopic[] {
  const perSubject = new Map<string, number>();
  const picked: FocusTopic[] = [];
  const ranked = candidates
    .filter((c) => c.practised > 0 && c.mastery < FOCUS_BELOW)
    .sort((a, b) => a.mastery - b.mastery || a.topicName.localeCompare(b.topicName));
  for (const { subjectName, topicName, mastery } of ranked) {
    const topic = { subjectName, topicName, mastery };
    const used = perSubject.get(topic.subjectName) ?? 0;
    if (used >= MAX_PER_SUBJECT) continue;
    perSubject.set(topic.subjectName, used + 1);
    picked.push(topic);
    if (picked.length === limit) break;
  }
  return picked;
}

export function overallMastery(scores: number[]): number {
  return scores.length === 0 ? 0 : Math.round(scores.reduce((sum, s) => sum + s, 0) / scores.length);
}
