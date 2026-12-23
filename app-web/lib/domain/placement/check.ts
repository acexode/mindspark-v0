import type { PlacementAnswer, PlacementTrack, TrackStop } from "./types";

/** The longest a check gets, and the length below which spare questions double-check a single right answer. */
export const MAX_QUESTIONS = 12;
export const MIN_QUESTIONS = 10;
/** With nothing right after this many, more questions would only discourage: the check ends and starts at the beginning. */
export const STOP_IF_NONE_RIGHT = 8;

/** What the answers so far say about one track, as positions on it. */
export interface Standing {
  right: number[];
  missed: number[];
  /** The furthest stop answered right (-1 for none). */
  known: number;
  /** The earliest stop missed (the track's length for none). */
  wall: number;
}

export function standingOn(track: PlacementTrack, answers: readonly PlacementAnswer[]): Standing {
  const right: number[] = [];
  const missed: number[] = [];
  track.stops.forEach((stop, i) => {
    const answer = answers.find((a) => a.sub === stop.subtopicId);
    if (answer) (answer.outcome === "right" ? right : missed).push(i);
  });
  return { right, missed, known: right.at(-1) ?? -1, wall: missed[0] ?? track.stops.length };
}

export interface NextStop {
  track: PlacementTrack;
  stop: TrackStop;
}

/**
 * Where the next question comes from, or null when the check is over. Depends only on the tracks and the answers.
 *
 * First once round every topic that has earlier work, at the end of the class before; after two misses in a row the next
 * topic starts lower. Then again round the topics whose answer is still open, one step up after a right answer and well
 * down after a miss, topics with a miss first.
 */
export function nextStop(tracks: readonly PlacementTrack[], answers: readonly PlacementAnswer[]): NextStop | null {
  if (answers.length >= MAX_QUESTIONS) return null;
  if (answers.length >= STOP_IF_NONE_RIGHT && !answers.some((a) => a.outcome === "right")) return null;

  const lowered = answers.length >= 2 && answers.slice(-2).every((a) => a.outcome !== "right");
  const open = tracks.flatMap((track, order) => {
    const standing = standingOn(track, answers);
    const at = nextOn(track, standing, lowered);
    return at === null ? [] : [{ track, order, at, asked: standing.right.length + standing.missed.length, missed: standing.missed.length > 0 }];
  });
  open.sort((a, b) => a.asked - b.asked || Number(b.missed) - Number(a.missed) || a.order - b.order);
  if (open[0]) return { track: open[0].track, stop: open[0].track.stops[open[0].at]! };
  return answers.length < MIN_QUESTIONS ? secondLook(tracks, answers) : null;
}

function nextOn(track: PlacementTrack, standing: Standing, lowered: boolean): number | null {
  const { right, missed, known, wall } = standing;
  if (right.length + missed.length === 0) {
    const anchor = askableBetween(track, -1, track.stops.length).filter((i) => track.stops[i]!.band < 0).at(-1);
    // Nothing from an earlier class: the whole topic is new this year, so there is nothing to ask.
    if (anchor === undefined) return null;
    return lowered ? (stepDown(track, anchor) ?? anchor) : anchor;
  }
  const between = askableBetween(track, known, wall);
  if (between.length === 0) return null;
  if (missed.length === 0) return between[0]!;
  return known === -1 ? stepDown(track, wall) : between[Math.floor((between.length - 1) / 2)]!;
}

/** From a miss: the end of the class before that one, or halfway to the beginning when it was the first class already. */
function stepDown(track: PlacementTrack, from: number): number | null {
  const below = askableBetween(track, -1, from);
  const earlierClass = below.filter((i) => track.stops[i]!.band < track.stops[from]!.band);
  return earlierClass.at(-1) ?? below[Math.floor((below.length - 1) / 2)] ?? null;
}

/** Askable stops strictly between two positions. A stop with an answer is always one of the two ends. */
function askableBetween(track: PlacementTrack, low: number, high: number): number[] {
  return track.stops.flatMap((stop, i) => (stop.askable && i > low && i < high ? [i] : []));
}

/** Spare questions go to topics resting on one right answer, which one lucky guess can give. */
function secondLook(tracks: readonly PlacementTrack[], answers: readonly PlacementAnswer[]): NextStop | null {
  for (const track of tracks) {
    const { right, missed, known } = standingOn(track, answers);
    if (right.length !== 1 || missed.length > 0) continue;
    const below = askableBetween(track, -1, known).at(-1);
    if (below !== undefined) return { track, stop: track.stops[below]! };
  }
  return null;
}

/** About how many questions there will be, for "Question 3 of about 12". */
export function expectedQuestions(tracks: readonly PlacementTrack[]): number {
  const asked = tracks.filter((t) => t.stops.some((s) => s.askable && s.band < 0)).length;
  return Math.min(MAX_QUESTIONS, Math.max(asked * 2, Math.min(MIN_QUESTIONS, askableCount(tracks))));
}

const askableCount = (tracks: readonly PlacementTrack[]) => tracks.reduce((n, t) => n + t.stops.filter((s) => s.askable).length, 0);

/** Enough earlier work, in enough topics, for a check to say anything. A thin subject simply has no check. */
export function canPlace(tracks: readonly PlacementTrack[]): boolean {
  const topics = tracks.filter((t) => t.stops.some((s) => s.askable && s.band < 0));
  return topics.length >= 3 && askableCount(tracks) >= 8;
}
