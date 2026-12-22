import "server-only";
import { getQuestionById, getSubject, getSubtopic, getTopic, idSlug } from "@/lib/content/loader";
import { misconceptionNote, type MisconceptionNote } from "@/lib/content/misconception-note";
import { allSubtopicIds, learnHref, subtopicIdsForTopic } from "@/lib/content/navigation";
import { initialRating, practisedMastery } from "@/lib/domain/arena/rating";
import { readArena, type ArenaMatch, type ArenaRecent, type ArenaState, type PersonalBest, type SubjectRating, type WeeklyEntry } from "@/lib/domain/arena/types";
import { lagosWeek, weeklyKey, type LagosWeek } from "@/lib/domain/arena/week";
import type { StudentProfile } from "@/lib/domain/student/types";
import { arenaSubjects, hasWeeklySet, type ArenaSubject } from "./bank";

/** Read models for the Arena pages. Everything is derived on read from the profile and the content. */

export interface SubjectCard {
  id: string;
  slug: string;
  name: string;
  accent: string;
  mine: boolean;
  topics: number;
  rating: SubjectRating | null;
  /** Where a first duel would start, for an unrated subject. */
  startRating: number;
  weekly: WeeklyEntry | null;
  hasWeekly: boolean;
}

export interface HubView {
  arena: ArenaState;
  week: LagosWeek;
  subjects: SubjectCard[];
  recent: Array<ArenaRecent & { subjectName: string; topicName?: string }>;
  bests: Array<PersonalBest & { topicId: string; topicName: string; subjectName: string; subjectSlug: string; topicSlug: string }>;
}

function card(s: ArenaSubject, profile: StudentProfile, arena: ArenaState, week: LagosWeek): SubjectCard {
  return {
    id: s.subject.id,
    slug: idSlug(s.subject.id),
    name: s.subject.name,
    accent: s.subject.accentColor,
    mine: profile.selectedSubjectIds.includes(s.subject.id),
    topics: s.topics.length,
    rating: arena.ratings[s.subject.id] ?? null,
    startRating: initialRating(practisedMastery(profile.mastery, allSubtopicIds(s.subject))),
    weekly: arena.weekly[weeklyKey(week.id, s.subject.id)] ?? null,
    hasWeekly: hasWeeklySet(s),
  };
}

export function hubView(profile: StudentProfile, now = new Date()): HubView {
  const arena = readArena(profile.arena);
  const week = lagosWeek(now);
  const subjects = arenaSubjects(profile).map((s) => card(s, profile, arena, week));
  const recent = arena.recent.slice(0, 6).map((r) => ({
    ...r,
    subjectName: getSubject(r.subjectId)?.name ?? "A subject",
    topicName: r.topicId ? getTopic(r.topicId)?.topic.name : undefined,
  }));
  const bests = Object.entries(arena.bests)
    .flatMap(([topicId, b]) => {
      const found = getTopic(topicId);
      return found ? [{ ...b, topicId, topicName: found.topic.name, subjectName: found.subject.name, subjectSlug: idSlug(found.subject.id), topicSlug: idSlug(topicId) }] : [];
    })
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 6);
  return { arena, week, subjects, recent, bests };
}

export interface TopicRow {
  id: string;
  slug: string;
  name: string;
  questions: number;
  mastery: { score: number; evidence: number };
  best: PersonalBest | null;
}

export function topicRows(s: ArenaSubject, profile: StudentProfile): TopicRow[] {
  const arena = readArena(profile.arena);
  return s.topics.map(({ topic, questions }) => ({
    id: topic.id,
    slug: idSlug(topic.id),
    name: topic.name,
    questions: questions.length,
    mastery: practisedMastery(profile.mastery, subtopicIdsForTopic(topic)),
    best: arena.bests[topic.id] ?? null,
  }));
}

export interface ResultTurn {
  index: number;
  stem: string;
  correct: boolean;
  timedOut: boolean;
  ms: number;
  yourAnswer?: string;
  rightAnswer: string;
  explanation: string;
  subtopicName: string;
  lessonHref?: string;
  misconception?: MisconceptionNote;
  opponentCorrect?: boolean;
}

/** The finished match, question by question. Only built once the match is submitted: it carries the answers. */
export function resultTurns(match: ArenaMatch): ResultTurn[] {
  if (!match.submittedAt) return [];
  return match.turns.flatMap((turn, index) => {
    const q = getQuestionById(turn.questionId);
    if (!q?.options) return [];
    const text = (id?: string) => q.options!.find((o) => o.id === id)?.text;
    const where = getSubtopic(q.subtopicId);
    return [
      {
        index,
        stem: q.stem,
        correct: Boolean(turn.correct),
        timedOut: Boolean(turn.timedOut),
        ms: turn.ms ?? turn.limitMs,
        yourAnswer: text(turn.optionId),
        rightAnswer: text(q.correctOptionId) ?? "",
        explanation: q.explanation,
        subtopicName: where?.subtopic.name ?? "",
        lessonHref: where ? learnHref(where.subject, where.topic, where.subtopic) : undefined,
        misconception: misconceptionNote(q, turn.optionId, Boolean(turn.correct)) ?? undefined,
        opponentCorrect: match.bot?.turns[index]?.correct,
      },
    ];
  });
}

/** The lessons behind the questions missed, most-missed first, at most three. */
export function lessonsToRevisit(turns: ResultTurn[]): Array<{ name: string; href: string; missed: number }> {
  const byHref = new Map<string, { name: string; href: string; missed: number }>();
  for (const t of turns) {
    if (t.correct || !t.lessonHref) continue;
    const entry = byHref.get(t.lessonHref) ?? { name: t.subtopicName, href: t.lessonHref, missed: 0 };
    entry.missed += 1;
    byHref.set(t.lessonHref, entry);
  }
  return [...byHref.values()].sort((a, b) => b.missed - a.missed).slice(0, 3);
}

export function scopeNames(match: Pick<ArenaMatch, "subjectId" | "topicId">): { subjectName: string; subjectSlug: string; accent: string; topicName?: string; topicSlug?: string } {
  const subject = getSubject(match.subjectId);
  const topic = match.topicId ? getTopic(match.topicId)?.topic : undefined;
  return {
    subjectName: subject?.name ?? "Subject",
    subjectSlug: idSlug(match.subjectId),
    accent: subject?.accentColor ?? "#3D3FD6",
    topicName: topic?.name,
    topicSlug: topic ? idSlug(topic.id) : undefined,
  };
}
