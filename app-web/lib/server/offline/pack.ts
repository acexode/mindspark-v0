import "server-only";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { filterSubjectForClass } from "@/lib/content/class-visibility";
import { getContentIndex, getLesson, getQuestions, getRevisionCard, getSubject, getTopic, idSlug, type ContentIndex } from "@/lib/content/loader";
import { passagesFor } from "@/lib/content/passages";
import { toPublicLesson, type Question, type Subject, type Topic } from "@/lib/content/schema";
import { progressionContextFor, subjectProgression } from "@/lib/content/topic-progress";
import { isTopicCleared, TOPIC_PRACTICE_UNLOCK_PERCENT } from "@/lib/domain/mastery/progression";
import { isOfflineType } from "@/lib/domain/offline/grade";
import { PACK_FORMAT, type OfflinePack, type PackListing, type PackQuestion } from "@/lib/domain/offline/types";
import { cardForSubtopics } from "@/lib/domain/revision/for-class";
import { experienceFor } from "@/lib/domain/student/experience";
import type { StudentProfile } from "@/lib/domain/student/types";

/** The part of a pack that is the same for everyone who sees the same lessons of the topic. */
type Content = Omit<OfflinePack, "version" | "lockedBy" | "passMark">;
interface Built {
  content: Content;
  hash: string;
  /** About what a phone downloads: the pack as it travels, compressed. */
  bytes: number;
}

/** Rebuilt with the content index, so a pack can never be older than the lessons it came from. */
const built = new WeakMap<ContentIndex, Map<string, Built | null>>();

const PACK_FIELDS = ["id", "subtopicId", "type", "stem", "options", "difficulty", "media", "passageId", "explanation", "correctOptionId", "correctValue", "tolerance", "distractorRationale"] as const satisfies readonly (keyof PackQuestion)[];

function toPackQuestion(question: Question): PackQuestion {
  return Object.fromEntries(PACK_FIELDS.flatMap((field) => (question[field] === undefined ? [] : [[field, question[field]]]))) as PackQuestion;
}

/** Only pictures on our own site: anything else could not be kept, and must not be asked for on a student's behalf. */
const ownPicture = (src: string): boolean => /^\/(?!\/)[^?#\\]*\.(svg|png|jpe?g|webp|gif|avif)$/i.test(src) && !src.split("/").includes("..");

function picturesIn(content: Omit<Content, "assets">): string[] {
  const found = [
    ...content.lessons.flatMap(({ lesson }) => lesson?.blocks.flatMap((block) => (block.type === "image" ? [block.src] : [])) ?? []),
    ...content.questions.flatMap((question) => (question.media ? [question.media.src] : [])),
    ...(content.revision?.sections.flatMap((section) => (section.kind === "diagram" ? [section.src] : [])) ?? []),
  ];
  return [...new Set(found)].filter(ownPicture).sort();
}

function build(subject: Subject, topic: Topic): Built | null {
  const subtopics = [...topic.subtopics].sort((a, b) => a.order - b.order);
  const lessons = subtopics.map((subtopic) => {
    const lesson = getLesson(subtopic.id);
    return { subtopicId: subtopic.id, slug: idSlug(subtopic.id), name: subtopic.name, lesson: lesson && toPublicLesson(lesson) };
  });
  // Every question of these lessons, so a lesson's own quick checks are always among them.
  const questions = subtopics.flatMap((subtopic) => getQuestions(subtopic.id)).filter((question) => isOfflineType(question.type));
  if (questions.length === 0 && lessons.every(({ lesson }) => !lesson)) return null;
  const card = getRevisionCard(topic.id);
  const rest: Omit<Content, "assets"> = {
    format: PACK_FORMAT,
    id: topic.id,
    subject: { id: subject.id, slug: idSlug(subject.id), name: subject.name, accentColor: subject.accentColor },
    topic: { slug: idSlug(topic.id), name: topic.name, summary: topic.summary, order: topic.order },
    lessons,
    questions: questions.map(toPackQuestion),
    passages: passagesFor(questions),
    revision: card && cardForSubtopics(card, topic.subtopics),
  };
  const content: Content = { ...rest, assets: picturesIn(rest) };
  const json = JSON.stringify(content);
  return { content, hash: createHash("sha256").update(json).digest("base64url").slice(0, 16), bytes: gzipSync(json).length };
}

/** `topic` as this student sees it: only the lessons their class can open. */
function builtFor(subject: Subject, topic: Topic): Built | null {
  const index = getContentIndex();
  const packs = built.get(index) ?? new Map<string, Built | null>();
  built.set(index, packs);
  const key = `${topic.id}|${topic.subtopics.map((subtopic) => subtopic.id).join(",")}`;
  if (!packs.has(key)) packs.set(key, build(subject, topic));
  return packs.get(key) ?? null;
}

type Lock = Pick<OfflinePack, "lockedBy" | "passMark">;

/**
 * What stands before each topic for this student. When several topics do, it is the nearest: opening it means the others
 * have been passed already, so a device that opens topics one after another never gets ahead of the server.
 */
function locksIn(subject: Subject, profile: StudentProfile): (topicId: string) => Lock {
  const passMark = experienceFor(profile).progressionMode === "sequential" ? TOPIC_PRACTICE_UNLOCK_PERCENT : null;
  const progression = subjectProgression(subject, progressionContextFor(profile));
  return (topicId) => {
    if (passMark === null || progression.isUnlocked(topicId)) return { lockedBy: null, passMark };
    const before = progression.items.slice(0, progression.items.findIndex((item) => item.id === topicId));
    const nearest = before.reverse().find((item) => !isTopicCleared(item, progression.practiceBest));
    return { lockedBy: nearest ? { topicId: nearest.id, name: nearest.name } : null, passMark };
  };
}

const versionOf = (hash: string, lock: Lock): string => `${hash}.${createHash("sha256").update(JSON.stringify([PACK_FORMAT, lock.lockedBy, lock.passMark])).digest("base64url").slice(0, 6)}`;

/** The subject with only what this student may open, or null when it is not for their level or class. */
function visibleSubject(subjectId: string, profile: StudentProfile): Subject | null {
  const subject = getSubject(subjectId);
  if (!subject || subject.level !== profile.educationLevel) return null;
  const visible = filterSubjectForClass(subject, profile.classLevel);
  return visible.topics.length > 0 ? visible : null;
}

/** One topic for one student, or null when there is nothing here they could open online either. */
export function buildPack(topicId: string, profile: StudentProfile): OfflinePack | null {
  const subject = visibleSubject(getTopic(topicId)?.subject.id ?? "", profile);
  const topic = subject?.topics.find((entry) => entry.id === topicId);
  const pack = subject && topic ? builtFor(subject, topic) : null;
  if (!subject || !pack) return null;
  const lock = locksIn(subject, profile)(topicId);
  return { ...pack.content, version: versionOf(pack.hash, lock), ...lock };
}

/** Everything in a subject this student can save, in the order it is taught. */
export function listPacks(subjectId: string, profile: StudentProfile): PackListing["packs"] {
  const subject = visibleSubject(subjectId, profile);
  if (!subject) return [];
  const lockOf = locksIn(subject, profile);
  return [...subject.topics]
    .sort((a, b) => a.order - b.order)
    .flatMap((topic) => {
      const pack = builtFor(subject, topic);
      if (!pack) return [];
      const { content, hash, bytes } = pack;
      return [
        {
          id: topic.id,
          version: versionOf(hash, lockOf(topic.id)),
          name: topic.name,
          subjectId: subject.id,
          subjectSlug: content.subject.slug,
          topicSlug: content.topic.slug,
          bytes,
          lessons: content.lessons.filter(({ lesson }) => lesson).length,
          questions: content.questions.length,
        },
      ];
    });
}
