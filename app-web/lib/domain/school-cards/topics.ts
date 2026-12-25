import type { LessonStanding } from "@/lib/domain/family/subjects";
import { SURE_ANSWERS, WEAK } from "@/lib/domain/family/subjects";
import type { ReportCard } from "@/lib/domain/school-results/types";
import { isLow } from "./words";

/**
 * The topics behind a low mark, for the student and their parent only. They come from the student's own answers on Mindspark
 * at the moment of reading; they are never kept on the card, printed on it, or shown to anyone at the school.
 */
export interface TopicLesson extends LessonStanding {
  /** Subtopic id. */
  id: string;
  href: string;
}
export interface BehindMark {
  subjectKey: string;
  subject: string;
  total: number;
  topics: TopicLesson[];
}
export const TOPICS_SHOWN = 3;

/** Lessons they get wrong more than right, weakest first, once there are enough answers to say so. */
export function weakLessons(lessons: readonly TopicLesson[]): TopicLesson[] {
  return lessons
    .filter((l) => l.answers >= SURE_ANSWERS && l.score < WEAK)
    .sort((a, b) => a.score - b.score || a.name.localeCompare(b.name))
    .slice(0, TOPICS_SHOWN);
}

/** Low subjects with something to show for them, lowest first. A subject we can say nothing true about is left out. */
export function behindMarks(card: Pick<ReportCard, "subjects" | "bands">, lessonsIn: (subjectId: string) => readonly TopicLesson[]): BehindMark[] {
  return card.subjects
    .filter((s) => s.subjectId && isLow(s, card))
    .sort((a, b) => a.total - b.total)
    .flatMap((s) => {
      const topics = weakLessons(lessonsIn(s.subjectId!));
      return topics.length > 0 ? [{ subjectKey: s.key, subject: s.name, total: s.total, topics }] : [];
    });
}
