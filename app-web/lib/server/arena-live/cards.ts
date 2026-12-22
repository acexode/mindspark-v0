import "server-only";
import type { Question } from "@/lib/content/schema";
import { answerLimitMs, readingGraceMs } from "@/lib/domain/arena/timing";
import type { RoomCard } from "@/lib/domain/arena-live/types";
import { seededRng, shuffled } from "@/lib/domain/utme/random";
import type { StudentProfile } from "@/lib/domain/student/types";
import { arenaSubjectById, arenaSubjects, type ArenaSubject } from "@/lib/server/arena/bank";

/** The questions for one game: enough that a fast player does not meet the same one twice. */
const DECK = 90;
/** A topic needs this many to carry a live game. */
export const LIVE_MIN = 20;

export function liveTopics(subject: ArenaSubject): ArenaSubject["topics"] {
  return subject.topics.filter((t) => t.questions.length >= LIVE_MIN);
}

/** Long questions suit nobody racing a clock: the longest are left out while there are enough without them. */
const LONG = 420;
const chars = (q: Question) => q.stem.length + (q.options ?? []).reduce((n, o) => n + o.text.length, 0);

export function dealCards(subjectId: string, topicId: string | undefined, classLevel: string, seed: string): RoomCard[] | null {
  const subject = arenaSubjectById(subjectId, classLevel);
  if (!subject) return null;
  const pool = topicId ? liveTopics(subject).find((t) => t.topic.id === topicId)?.questions : subject.weeklyPool;
  if (!pool || pool.length < LIVE_MIN) return null;
  const short = pool.filter((q) => chars(q) <= LONG);
  const rng = seededRng(`${seed}:deck`);
  return shuffled(short.length >= LIVE_MIN ? short : pool, rng)
    .slice(0, DECK)
    .map((q) => ({
      id: q.id,
      difficulty: q.difficulty,
      order: shuffled(q.options!.map((o) => o.id), rng),
      key: q.correctOptionId!,
      graceMs: readingGraceMs(chars(q)),
      limitMs: answerLimitMs(q.difficulty),
    }));
}

/** Whether a live game can be played on this topic. */
export function isLiveTopic(profile: StudentProfile, subjectId: string, topicId: string): boolean {
  const subject = arenaSubjectById(subjectId, profile.classLevel);
  return subject !== null && liveTopics(subject).some((t) => t.topic.id === topicId);
}

/** What a room can be about, the student's own subjects first. */
export function liveSubjects(profile: StudentProfile) {
  return arenaSubjects(profile)
    .filter((s) => s.weeklyPool.length >= LIVE_MIN)
    .map((s) => ({
      id: s.subject.id,
      name: s.subject.name,
      mine: profile.selectedSubjectIds.includes(s.subject.id),
      topics: liveTopics(s).map((t) => ({ id: t.topic.id, name: t.topic.name, questions: t.questions.length })),
    }));
}
