import { appendEvents, progressEvents, viewEvent } from "@/lib/domain/exam-analytics/events";
import type { MockSessionOf } from "./mock-store";

/** One autosaved option: a single letter, as the exam screen sends. */
const OPTION = /^[a-h]$/;

const paperIds = (session: MockSessionOf<string>) => new Set(session.sections.flatMap((s) => s.questionIds));

/**
 * Takes an autosave or submission into the session: only questions on this paper and well-formed options are
 * kept, and what changed is added to the coach's trail at the server's time `now`.
 */
export function acceptProgress(session: MockSessionOf<string>, answers: unknown, flagged: unknown, now: Date): void {
  const ids = paperIds(session);
  const nextAnswers = Object.fromEntries(
    Object.entries(answers && typeof answers === "object" ? answers : {}).filter((entry): entry is [string, string] => ids.has(entry[0]) && typeof entry[1] === "string" && OPTION.test(entry[1])),
  );
  const nextFlagged = Array.isArray(flagged) ? [...new Set(flagged.filter((q): q is string => typeof q === "string" && ids.has(q)))] : [];
  const added = progressEvents({ answers: session.answers, flagged: session.flagged }, { answers: nextAnswers, flagged: nextFlagged }, now.toISOString());
  session.answers = nextAnswers;
  session.flagged = nextFlagged;
  if (added.length > 0) session.events = appendEvents(session.events, added);
}

/** A "question shown" ping. Returns false, changing nothing, for a question not on the paper or a repeat. */
export function acceptView(session: MockSessionOf<string>, questionId: unknown, now: Date): boolean {
  if (typeof questionId !== "string" || !paperIds(session).has(questionId)) return false;
  const event = viewEvent(session.events ?? [], questionId, now.toISOString());
  if (!event) return false;
  const next = appendEvents(session.events, [event]);
  if (next.length === (session.events?.length ?? 0)) return false;
  session.events = next;
  return true;
}

/** Mastery of each subtopic before a paper is marked; subtopics never practised are left out. */
export function masterySnapshot(mastery: Record<string, { score: number; evidenceCount: number }>, subtopicIds: Iterable<string>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of subtopicIds) {
    const record = mastery[id];
    if (record && record.evidenceCount > 0) out[id] = record.score;
  }
  return out;
}
