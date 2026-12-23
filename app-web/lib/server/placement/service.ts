import "server-only";
import { placementTracks } from "@/lib/content/placement";
import { getLesson, getPassage, getQuestions, getSubject, idSlug } from "@/lib/content/loader";
import { toPublicQuestion, type Passage, type PublicQuestion, type Question, type Subject } from "@/lib/content/schema";
import { buildSubjectOverview, type SubjectOverview } from "@/lib/content/study-overview";
import { gradeAnswer } from "@/lib/domain/assessment/grading";
import { canPlace, expectedQuestions, nextStop, PASSAGE_MAX } from "@/lib/domain/placement/check";
import { firstStop, placeAll, resultOf } from "@/lib/domain/placement/place";
import { offerFor, PLACEMENT_CLASSES, readPlacement, sittingFor, type PlacementOffer } from "@/lib/domain/placement/state";
import { reasonFor, toneOf, type PlacementTone } from "@/lib/domain/placement/words";
import type { PlacementAnswer, PlacementSitting, PlacementTrack, SubjectPlacement } from "@/lib/domain/placement/types";
import type { StudentProfile } from "@/lib/domain/student/types";
import { mixOptions } from "@/lib/domain/assessment/option-order";
import { seededRng, shuffled } from "@/lib/domain/utme/random";
import { isArenaQuestion } from "@/lib/server/arena/bank";

/** Fewer than this and a second check would ask the same question again. */
const MIN_PER_SUBTOPIC = 2;

/** Published four-option questions that stand on their own: the Arena's rule, for the same reasons. */
const questionsFor = (subtopicId: string): Question[] => getQuestions(subtopicId).filter(isArenaQuestion);

/** A minute and a half of reading at this age. Longer passages are for practice, not for a check of ten questions. */
export const MAX_PASSAGE_WORDS = 200;

/** Short passages of a subtopic with enough of their own questions to settle it. A cloze or a long text is another skill. */
function passagesOf(subtopicId: string): Array<{ passage: Passage; questions: Question[] }> {
  const byPassage = new Map<string, Question[]>();
  for (const q of getQuestions(subtopicId)) {
    if (q.passageId && isArenaQuestion({ ...q, passageId: undefined })) byPassage.set(q.passageId, [...(byPassage.get(q.passageId) ?? []), q]);
  }
  return [...byPassage]
    .flatMap(([id, questions]) => {
      const passage = getPassage(id);
      const fits = passage?.kind === "comprehension" && passage.text.trim().split(/\s+/).length <= MAX_PASSAGE_WORDS && questions.length >= PASSAGE_MAX;
      return fits ? [{ passage, questions }] : [];
    })
    .sort((a, b) => a.passage.id.localeCompare(b.passage.id));
}

/** A subtopic is asked about with a question that stands alone where it has them, and with a passage only where it has none. */
function askableAs(subtopicId: string): "question" | "passage" | null {
  if (questionsFor(subtopicId).length >= MIN_PER_SUBTOPIC) return "question";
  return passagesOf(subtopicId).length > 0 ? "passage" : null;
}

export function tracksFor(subject: Subject, classLevel: string): PlacementTrack[] {
  return placementTracks(subject, classLevel, askableAs);
}

/** The subject, if this student can take its check. */
export function placeableSubject(profile: StudentProfile, subjectId: string): Subject | null {
  if (profile.educationLevel !== "secondary" || !PLACEMENT_CLASSES.includes(profile.classLevel)) return null;
  const subject = getSubject(subjectId);
  return subject && canPlace(tracksFor(subject, profile.classLevel)) ? subject : null;
}

/** An ordinary question for its class: middling first, since an easy one is easy to guess and a hard one tests more than the topic. */
const DIFFICULTY_ORDER = [2, 1, 3];

/** The question for one subtopic in one sitting. The seed alone decides, so a reload asks the same one. */
export function questionFor(seed: string, subtopicId: string): Question | null {
  const pool = questionsFor(subtopicId);
  const level = DIFFICULTY_ORDER.find((d) => pool.some((q) => q.difficulty === d));
  const ranked = pool.filter((q) => q.difficulty === level).sort((a, b) => a.id.localeCompare(b.id));
  return ranked[Math.floor(seededRng(`${seed}:${subtopicId}`)() * ranked.length)] ?? null;
}

/** The questions on one passage in one sitting, in reading order: middling ones first choice, as elsewhere. */
export function passageQuestionsFor(seed: string, subtopicId: string): Question[] {
  const rng = seededRng(`${seed}:${subtopicId}`);
  const passages = passagesOf(subtopicId);
  const chosen = passages[Math.floor(rng() * passages.length)];
  if (!chosen) return [];
  const rank = (q: Question) => DIFFICULTY_ORDER.indexOf(q.difficulty);
  return shuffled(chosen.questions, rng)
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, PASSAGE_MAX)
    .sort((a, b) => a.id.localeCompare(b.id));
}

/** What to ask now, or null when the check is over. */
export function currentQuestion(tracks: PlacementTrack[], sitting: PlacementSitting): { question: Question; topicName: string } | null {
  const next = nextStop(tracks, sitting.answers);
  if (!next) return null;
  const { subtopicId, passage } = next.stop;
  const question = passage
    ? passageQuestionsFor(sitting.seed, subtopicId)[sitting.answers.filter((a) => a.sub === subtopicId).length]
    : questionFor(sitting.seed, subtopicId);
  return question ? { question, topicName: next.track.topicName } : null;
}

export interface PlacementQuestionView {
  number: number;
  about: number;
  topicName: string;
  /** Without its key, options in this sitting's order. */
  question: PublicQuestion;
  /** The passage the question is about, when it is about one. */
  passage?: Passage;
}

export function questionView(subject: Subject, sitting: PlacementSitting): PlacementQuestionView | null {
  const tracks = tracksFor(subject, sitting.classLevel);
  const now = currentQuestion(tracks, sitting);
  if (!now) return null;
  const question = toPublicQuestion(now.question);
  const passage = question.passageId ? getPassage(question.passageId) : undefined;
  return {
    ...(passage ? { passage } : {}),
    number: sitting.answers.length + 1,
    about: Math.max(expectedQuestions(tracks), sitting.answers.length + 1),
    topicName: now.topicName,
    question: { ...question, options: mixOptions(question.options ?? [], seededRng(`${sitting.seed}:${question.id}:options`)) },
  };
}

/**
 * One answer to the question being asked, given the stored entry. An answer to any other question (a second tap, an old
 * tab) changes nothing. The last answer turns the sitting into a result.
 */
export function withAnswer(entry: SubjectPlacement, subject: Subject, classLevel: string, given: { questionId: string; optionId: string | null }, now: Date): SubjectPlacement {
  const sitting = sittingFor(entry, classLevel);
  if (!sitting) return entry;
  const tracks = tracksFor(subject, classLevel);
  const asked = currentQuestion(tracks, sitting)?.question;
  if (!asked || asked.id !== given.questionId) return entry;
  if (given.optionId !== null && !asked.options?.some((o) => o.id === given.optionId)) return entry;

  const outcome = given.optionId === null ? "not-learnt" : gradeAnswer(asked, { optionId: given.optionId }).correct ? "right" : "wrong";
  const answers: PlacementAnswer[] = [...sitting.answers, { q: asked.id, sub: asked.subtopicId, outcome }];
  const next = { ...sitting, answers };
  if (currentQuestion(tracks, next)) return { ...entry, sitting: next };
  return { result: resultOf(tracks, answers, classLevel, now.toISOString()) };
}

export interface PlacementOfferView {
  subjectId: string;
  name: string;
  slug: string;
  accent: string;
  kind: Exclude<PlacementOffer, null>;
  answered: number;
}

/** The checks to put in front of this student now, in their own subject order. */
export function placementOffers(profile: StudentProfile, overviews: readonly SubjectOverview[]): PlacementOfferView[] {
  if (!PLACEMENT_CLASSES.includes(profile.classLevel)) return [];
  const state = readPlacement(profile.placement);
  return overviews.flatMap((o) => {
    if (!placeableSubject(profile, o.id)) return [];
    const kind = offerFor(state[o.id], { classLevel: profile.classLevel, practisedSubtopics: o.practisedSubtopicCount, clearedTopics: o.clearedCount });
    if (!kind) return [];
    return [{ subjectId: o.id, name: o.name, slug: o.slug, accent: o.accent, kind, answered: sittingFor(state[o.id], profile.classLevel)?.answers.length ?? 0 }];
  });
}

export interface PlacementTopicView {
  id: string;
  name: string;
  href: string;
  open: boolean;
  start: number;
  startName: string | null;
  startHref: string | null;
  reason: string;
  stops: Array<{ id: string; name: string }>;
}

export interface PlacementResultView {
  tone: PlacementTone;
  first: { name: string; topicName: string; href: string; reason: string } | null;
  topics: PlacementTopicView[];
  /** Today's planner list was already set, so the plan follows the new start from tomorrow. */
  planTomorrow: boolean;
}

/** The result for the page. Worked out from the answers with today's content, so every name and link is current. */
export function resultView(profile: StudentProfile, subject: Subject, today: string): PlacementResultView | null {
  const result = readPlacement(profile.placement)[subject.id]?.result;
  if (!result) return null;
  const tracks = tracksFor(subject, result.classLevel);
  const places = placeAll(tracks, result.answers);
  const overview = buildSubjectOverview(subject, profile);
  const base = idSlug(subject.id);
  const lessonHref = (topicId: string, subtopicId: string) =>
    getLesson(subtopicId) ? `/learn/${base}/${idSlug(topicId)}/${idSlug(subtopicId)}` : `/library/${base}/${idSlug(topicId)}`;

  const topics = places.map((place): PlacementTopicView => {
    const { track, start } = place;
    const stop = track.stops[start];
    const status = overview.topics.find((t) => t.id === track.topicId)?.status;
    return {
      id: track.topicId,
      name: track.topicName,
      href: `/library/${base}/${idSlug(track.topicId)}`,
      open: status !== undefined && status !== "locked",
      start,
      startName: stop?.name ?? null,
      startHref: stop ? lessonHref(track.topicId, stop.subtopicId) : null,
      reason: reasonFor(place, result.answers),
      stops: track.stops.map((s) => ({ id: s.subtopicId, name: s.name })),
    };
  });

  const first = firstStop(places);
  return {
    tone: toneOf(places),
    first: first && {
      name: first.stop.name,
      topicName: first.place.track.topicName,
      href: lessonHref(first.place.track.topicId, first.stop.subtopicId),
      reason: reasonFor(first.place, result.answers),
    },
    topics,
    planTomorrow: profile.planner?.today?.date === today && profile.planner.today.sessions.length > 0,
  };
}
