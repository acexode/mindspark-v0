import "server-only";
import { getPassage, getQuestionById, getSubtopic } from "@/lib/content/loader";
import { toPublicQuestion, type Passage, type PublicQuestion } from "@/lib/content/schema";
import { dueMistakes, nextDueDate, type MistakeItem } from "@/lib/domain/mistakes/notebook";
import { localDate } from "@/lib/domain/student/activity";
import type { StudentProfile } from "@/lib/domain/student/types";

/** One review session asks at most this many; the rest wait for the next session. */
export const REVIEW_SESSION_SIZE = 20;

export interface NotebookEntry {
  questionId: string;
  /** The stem only, never the answer: it is the same text the question shows before answering. */
  stem: string;
  topicName: string;
  subtopicName: string;
  misses: number;
  dueOn: string;
  /** Right once already; one more right answer on a later day clears it. */
  halfway: boolean;
}

export interface NotebookGroup {
  subjectId: string;
  subjectName: string;
  accent: string;
  entries: NotebookEntry[];
}

export interface NotebookView {
  today: string;
  dueCount: number;
  total: number;
  cleared: number;
  nextDue: string | null;
  /** Due today, grouped by subject in the student's own subject order. */
  due: NotebookGroup[];
  laterCount: number;
}

/** Items whose question has been removed from content are skipped rather than shown broken. */
function resolve(item: MistakeItem) {
  const question = getQuestionById(item.questionId);
  const place = question ? getSubtopic(question.subtopicId) : null;
  return question && place ? { item, question, ...place } : null;
}

function group(items: MistakeItem[], order: string[]): NotebookGroup[] {
  const groups = new Map<string, NotebookGroup>();
  for (const resolved of items.map(resolve)) {
    if (!resolved) continue;
    const { item, question, subject, topic, subtopic } = resolved;
    const g = groups.get(subject.id) ?? { subjectId: subject.id, subjectName: subject.name, accent: subject.accentColor, entries: [] };
    g.entries.push({
      questionId: item.questionId,
      stem: question.stem,
      topicName: topic.name,
      subtopicName: subtopic.name,
      misses: item.misses,
      dueOn: item.dueOn,
      halfway: item.rightInARow > 0,
    });
    groups.set(subject.id, g);
  }
  const rank = (id: string) => (order.includes(id) ? order.indexOf(id) : order.length);
  return [...groups.values()].sort((a, b) => rank(a.subjectId) - rank(b.subjectId) || a.subjectName.localeCompare(b.subjectName));
}

export function buildNotebookView(profile: StudentProfile, today = localDate()): NotebookView {
  const notebook = profile.mistakes;
  const due = dueMistakes(notebook, today);
  const groups = group(due, profile.selectedSubjectIds);
  const dueCount = groups.reduce((n, g) => n + g.entries.length, 0);
  return {
    today,
    dueCount,
    total: notebook?.items.length ?? 0,
    cleared: notebook?.cleared ?? 0,
    nextDue: nextDueDate(notebook, today),
    due: groups,
    laterCount: (notebook?.items.length ?? 0) - due.length,
  };
}

/** For the Today page and the sidebar: just the number, without loading every question. */
export function dueMistakeCount(profile: StudentProfile, today = localDate()): number {
  return dueMistakes(profile.mistakes, today).length;
}

export interface ReviewQuestion {
  question: PublicQuestion;
  subjectName: string;
  accent: string;
  topicName: string;
  passage: Passage | null;
}

/**
 * The questions for one review session, answer keys stripped. Questions that share a passage stay
 * together so the student reads it once.
 */
export function buildReviewSet(profile: StudentProfile, today = localDate()): ReviewQuestion[] {
  const resolved = dueMistakes(profile.mistakes, today)
    .map(resolve)
    .filter((r) => r !== null)
    .slice(0, REVIEW_SESSION_SIZE);
  const firstSeen = new Map<string, number>();
  resolved.forEach((r, i) => {
    const key = r.question.passageId ?? r.question.id;
    if (!firstSeen.has(key)) firstSeen.set(key, i);
  });
  const keyOf = (r: (typeof resolved)[number]) => firstSeen.get(r.question.passageId ?? r.question.id)!;
  return [...resolved]
    .sort((a, b) => keyOf(a) - keyOf(b) || a.question.id.localeCompare(b.question.id))
    .map(({ question, subject, topic }) => ({
      question: toPublicQuestion(question),
      subjectName: subject.name,
      accent: subject.accentColor,
      topicName: topic.name,
      passage: question.passageId ? getPassage(question.passageId) : null,
    }));
}
