import { standingOn, type Standing } from "./check";
import type { PlacementAnswer, PlacementResult, PlacementTrack, TrackStop } from "./types";

/** Why a topic starts where it does; `words.ts` turns it into a sentence. */
export type PlaceReason =
  /** Everything the student could meet here is behind them. */
  | "all-past"
  /** Right up to here, and not beyond (or not asked beyond). */
  | "after-right"
  /** Right on later work but not on this. */
  | "gap"
  /** The passage did not go well, so the reading lessons are not passed over on the strength of a lesson beside them. */
  | "reading"
  | "from-beginning"
  /** Right answers that look like lucky guesses: the beginning is safer. */
  | "unsure"
  /** The topic has no work from earlier classes. */
  | "new-this-year"
  /** Not asked, for want of questions or time. */
  | "not-asked";

export interface TopicPlace {
  track: PlacementTrack;
  /** Position of the starting stop; the track's length when all of it is past. */
  start: number;
  reason: PlaceReason;
  standing: Standing;
}

/** Four options, so chance alone gives one in four. At or under this share, single right answers are not relied on. */
export const GUESSING_SHARE = 0.45;
const GUESSING_FROM = 5;

/** Mostly wrong among the questions tried ("I haven't learnt this" is not trying, and never counts against anyone). */
export function looksLikeGuessing(answers: readonly PlacementAnswer[]): boolean {
  const tried = answers.filter((a) => a.outcome !== "not-learnt");
  const right = tried.filter((a) => a.outcome === "right").length;
  return tried.length >= GUESSING_FROM && right / tried.length <= GUESSING_SHARE;
}

export function placeOn(track: PlacementTrack, answers: readonly PlacementAnswer[], guessing: boolean): TopicPlace {
  const standing = standingOn(track, answers);
  const { right, missed, known, wall } = standing;
  const at = (start: number, reason: PlaceReason): TopicPlace => ({ track, start, reason, standing });

  if (right.length + missed.length === 0) return at(0, track.stops.some((s) => s.band < 0) ? "not-asked" : "new-this-year");
  if (right.length === 0) return at(0, "from-beginning");
  if (guessing && right.length < 2) return at(0, "unsure");

  let start = Math.min(known + 1, wall);
  // This year's lessons are passed only by a right answer on each, never because a later one was right.
  const untested = track.stops.findIndex((s, i) => i < start && s.band === 0 && !right.includes(i));
  if (untested !== -1) start = untested;

  // A reading lesson is passed only by reading: a right answer on a passage, from this lesson or a later one.
  const unread = track.stops.findIndex((s, i) => i < start && s.passage && !right.some((r) => r >= i && track.stops[r]!.passage));
  if (unread !== -1) return at(unread, "reading");

  if (start >= track.stops.length) return at(start, "all-past");
  if (start === 0) return at(0, "from-beginning");
  return at(start, known > start ? "gap" : "after-right");
}

export function placeAll(tracks: readonly PlacementTrack[], answers: readonly PlacementAnswer[]): TopicPlace[] {
  const guessing = looksLikeGuessing(answers);
  return tracks.map((track) => placeOn(track, answers, guessing));
}

/** The first stop still ahead, in topic order: the lesson to open first. Null when nothing is ahead. */
export function firstStop(places: readonly TopicPlace[]): { place: TopicPlace; stop: TrackStop } | null {
  for (const place of places) {
    const stop = place.track.stops[place.start];
    if (stop) return { place, stop };
  }
  return null;
}

export function resultOf(tracks: readonly PlacementTrack[], answers: readonly PlacementAnswer[], classLevel: string, at: string): PlacementResult {
  const places = placeAll(tracks, answers);
  // Every topic up to the furthest one the student is part-way into, so there is never a locked topic between open ones,
  // and the one after it: finishing several half-done topics first would be a long wait for the next.
  const furthest = places.reduce((last, p, i) => (p.start > 0 ? i : last), -1);
  return {
    at,
    classLevel,
    answers: [...answers],
    pastSubtopicIds: places.flatMap((p) => p.track.stops.slice(0, p.start).map((s) => s.subtopicId)),
    openTopicIds: (furthest === -1 ? [] : places.slice(0, furthest + 2)).map((p) => p.track.topicId),
  };
}
