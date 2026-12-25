import "server-only";
import { classLevelsForSubtopic, isClassVisible, isYearGated } from "@/lib/content/class-visibility";
import { getQuestionById, getQuestions, getSubject, getSubtopic, getTopic } from "@/lib/content/loader";
import { progressionContextFor, subjectProgression } from "@/lib/content/topic-progress";
import { gradeAnswer } from "@/lib/domain/assessment/grading";
import { answerEvent } from "@/lib/domain/evidence/log";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { hitsFromEvidence, recordHits } from "@/lib/domain/misconceptions/detect";
import { readMisconceptionMap } from "@/lib/domain/misconceptions/summary";
import { checkpointScore } from "@/lib/domain/offline/checkpoint";
import { isAnswered, isOfflineType } from "@/lib/domain/offline/grade";
import type { OfflineEvent, SyncResult } from "@/lib/domain/offline/types";
import { localDate } from "@/lib/domain/student/activity";
import { experienceFor } from "@/lib/domain/student/experience";
import type { StudentProfile } from "@/lib/domain/student/types";
import { hitLookup } from "@/lib/server/misconceptions/catalogue";
import { statusEvents } from "@/lib/server/misconceptions/record";
import { applyAnswer, applyLessonVisit } from "@/lib/server/practice/answer";

export type TimedEvent = OfflineEvent & { when: Date };
type Of<K extends OfflineEvent["k"]> = Extract<OfflineEvent, { k: K }> & { when: Date };
export type Sessions = Record<string, Record<string, boolean>>;

/** Two answers to one question this close together are one answer whose button was pressed twice. */
const SAME_PRESS_MS = 5_000;
/** Practices left open per device, newest kept, and answers remembered for each. */
const OPEN_SESSIONS = 3;
const SESSION_ANSWERS = 60;

/**
 * Takes one batch of events, in order, and says what they do to a profile. Everything is decided here from our own
 * content: whether an answer was right, what it earns and what it opens. Synchronous, so it runs inside the profile's
 * lock together with the device's count (sync.ts). An event that cannot be used is counted and passed over.
 */
export class Applying {
  readonly evidence: EvidenceEvent[] = [];
  readonly tally: Omit<SyncResult, "upTo" | "opened"> = { answers: 0, correct: 0, lessons: 0, xp: 0, skipped: 0 };
  readonly sessions: Sessions;
  /** Topics each subject had open when the batch first touched it. */
  private readonly openBefore = new Map<string, Set<string>>();
  /** Topics found open: one never closes again within a batch. */
  private readonly open = new Set<string>();
  private readonly lastPress = new Map<string, number>();

  constructor(
    public profile: StudentProfile,
    sessions: Sessions = {},
  ) {
    this.sessions = { ...sessions };
  }

  take(event: TimedEvent): void {
    const used = event.k === "lesson" ? this.lesson(event) : event.k === "answer" ? this.answer(event) : this.finished(event);
    if (!used) this.tally.skipped += 1;
  }

  /** Names of topics that were locked before the batch and are not now, in the order they are taught. */
  opened(): string[] {
    return [...this.openBefore].flatMap(([subjectId, before]) => {
      const { items, unlocked } = this.progress(subjectId);
      return items.filter((item) => unlocked.has(item.id) && !before.has(item.id)).map((item) => item.name);
    });
  }

  private progress(subjectId: string) {
    const subject = getSubject(subjectId);
    if (!subject) return { items: [], unlocked: new Set<string>() };
    const progression = subjectProgression(subject, progressionContextFor(this.profile));
    return { items: progression.items, unlocked: new Set(progression.items.filter((item) => progression.isUnlocked(item.id)).map((item) => item.id)) };
  }

  /**
   * Whether the student could open this topic online at this moment. A locked one is refused: work in a later topic
   * counts as having passed the ones before it, so taking it would open them all.
   */
  private isOpen(subjectId: string, topicId: string): boolean {
    if (this.open.has(topicId)) return true;
    const { unlocked } = this.progress(subjectId);
    if (!this.openBefore.has(subjectId)) this.openBefore.set(subjectId, unlocked);
    if (unlocked.has(topicId)) this.open.add(topicId);
    return unlocked.has(topicId);
  }

  /** The subtopic's subject, when this student could open it online. */
  private subjectOf(subtopicId: string): string | null {
    const found = getSubtopic(subtopicId);
    if (!found || found.subject.level !== this.profile.educationLevel) return null;
    if (isYearGated(found.subject) && !isClassVisible(this.profile.classLevel, classLevelsForSubtopic(found.topic, found.subtopic))) return null;
    return this.isOpen(found.subject.id, found.topic.id) ? found.subject.id : null;
  }

  private lesson(event: Of<"lesson">): boolean {
    const subjectId = this.subjectOf(event.sub);
    if (!subjectId) return false;
    this.profile = applyLessonVisit(this.profile, subjectId, event.sub, event.when);
    this.evidence.push({ k: "lesson", at: event.when.toISOString(), sub: event.sub });
    this.tally.lessons += 1;
    return true;
  }

  private answer(event: Of<"answer">): boolean {
    const question = getQuestionById(event.q);
    if (!question || !isOfflineType(question.type) || !isAnswered(question, { opt: event.opt, value: event.value })) return false;
    if (!this.subjectOf(question.subtopicId)) return false;
    if (this.isRepeat(event)) return true;

    const { correct } = gradeAnswer(question, { optionId: event.opt, value: event.value });
    const { profile, update } = applyAnswer(this.profile, question, { correct, at: event.when, confidence: event.conf });
    const logged = answerEvent({ questionId: question.id, subtopicId: question.subtopicId, correct, src: event.src, optionId: event.opt, ms: event.ms, conf: event.conf, at: event.when });
    this.profile = profile;
    this.evidence.push(logged);
    this.patterns(logged, event.when);
    this.tally.answers += 1;
    this.tally.correct += correct ? 1 : 0;
    this.tally.xp += update.xpAwarded;
    if (event.src === "practice" && event.session) this.remember(event.session, question.id, correct);
    return true;
  }

  /** The same press sent twice, or a question already answered in this practice. Neither is a second answer. */
  private isRepeat(event: Of<"answer">): boolean {
    const pressed = Date.parse(event.at);
    const last = this.lastPress.get(event.q);
    this.lastPress.set(event.q, pressed);
    if (last !== undefined && Math.abs(pressed - last) < SAME_PRESS_MS) return true;
    return event.src === "practice" && event.session !== undefined && this.sessionOf(event.session)?.[event.q] !== undefined;
  }

  private sessionOf(id: string): Record<string, boolean> | undefined {
    return Object.hasOwn(this.sessions, id) ? this.sessions[id] : undefined;
  }

  private remember(session: string, questionId: string, right: boolean): void {
    const answers = this.sessionOf(session) ?? {};
    if (Object.keys(answers).length >= SESSION_ANSWERS) return;
    // Taken out and put back, so the practice last worked on is the last one here and the oldest goes first.
    delete this.sessions[session];
    Object.defineProperty(this.sessions, session, { value: { ...answers, [questionId]: right }, enumerable: true, configurable: true, writable: true });
    for (const old of Object.keys(this.sessions).slice(0, -OPEN_SESSIONS)) delete this.sessions[old];
  }

  /** The score comes from the answers we marked, whatever batch they came in. Best score wins, as online. */
  private finished(event: Of<"finished">): boolean {
    const answers = this.sessionOf(event.session);
    delete this.sessions[event.session];
    const found = getTopic(event.topic);
    if (!answers || !found || !this.isOpen(found.subject.id, found.topic.id)) return false;
    if (experienceFor(this.profile).progressionMode !== "sequential") return true;
    const score = checkpointScore(event.topic, answers, (id) => getQuestions(id).filter((question) => isOfflineType(question.type)).length);
    if (score !== null && score > (this.profile.topicPracticeBest[event.topic] ?? 0)) {
      this.profile = { ...this.profile, topicPracticeBest: { ...this.profile.topicPracticeBest, [event.topic]: score } };
    }
    return true;
  }

  /** A wrong option that means a known mistake, on the day it was chosen. Never stops an answer from counting. */
  private patterns(event: EvidenceEvent, when: Date): void {
    try {
      const day = localDate(when);
      const hits = hitsFromEvidence([event], hitLookup, day);
      if (hits.length === 0) return;
      const { map, changes } = recordHits(readMisconceptionMap(this.profile.misconceptions), hits, day);
      this.profile = { ...this.profile, misconceptions: map };
      this.evidence.push(...statusEvents(changes, when.toISOString()));
    } catch (error) {
      console.warn(`[offline] could not record a pattern: ${error instanceof Error ? error.name : "error"}`);
    }
  }
}
