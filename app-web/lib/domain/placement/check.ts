import type { PlacementAnswer, PlacementTrack, TrackStop } from "./types";

/** The longest a check gets, and the length below which spare questions double-check a single right answer. */
export const MAX_QUESTIONS = 12;
export const MIN_QUESTIONS = 10;
/** With nothing right after this many, more questions would only discourage: the check ends and starts at the beginning. */
export const STOP_IF_NONE_RIGHT = 8;

/**
 * A passage is worth reading only for more than one question, and one lucky guess should not settle a reading lesson. So
 * two questions, and a third only when they disagree: best of three.
 */
export const PASSAGE_RIGHT = 2;
export const PASSAGE_MAX = 3;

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
    const given = answers.filter((a) => a.sub === stop.subtopicId);
    // One question anywhere else, the best of three on a passage: known when most of them were right.
    if (given.length > 0) (rightAmong(given) * 2 > given.length ? right : missed).push(i);
  });
  return { right, missed, known: right.at(-1) ?? -1, wall: missed[0] ?? track.stops.length };
}

const rightAmong = (answers: readonly PlacementAnswer[]) => answers.filter((a) => a.outcome === "right").length;

/** The last two lessons asked about were both missed. Two misses on one passage are one lesson. */
function missedTwoInARow(answers: readonly PlacementAnswer[]): boolean {
  const lastTwo = [...new Set(answers.map((a) => a.sub))].slice(-2);
  return lastTwo.length === 2 && lastTwo.every((sub) => {
    const given = answers.filter((a) => a.sub === sub);
    return rightAmong(given) * 2 <= given.length;
  });
}

/** The passage being read, while its answers do not settle it yet. "I haven't learnt this" settles it: no more questions on it. */
function openPassage(tracks: readonly PlacementTrack[], answers: readonly PlacementAnswer[]): NextStop | null {
  const last = answers.at(-1)?.sub;
  for (const track of tracks) {
    const stop = track.stops.find((s) => s.passage && s.subtopicId === last);
    if (!stop) continue;
    const given = answers.filter((a) => a.sub === last);
    const right = rightAmong(given);
    const settled = right >= PASSAGE_RIGHT || given.length - right >= PASSAGE_RIGHT || given.some((a) => a.outcome === "not-learnt");
    return settled ? null : { track, stop };
  }
  return null;
}

/** One passage is enough reading for a short check, and it has to fit whole: otherwise its lessons cannot be asked about. */
function withoutSpentPassages(tracks: readonly PlacementTrack[], answers: readonly PlacementAnswer[]): readonly PlacementTrack[] {
  const read = tracks.some((t) => t.stops.some((s) => s.passage && answers.some((a) => a.sub === s.subtopicId)));
  if (!read && answers.length + PASSAGE_MAX <= MAX_QUESTIONS) return tracks;
  return tracks.map((t) => (t.stops.some((s) => s.passage) ? { ...t, stops: t.stops.map((s) => (s.passage ? { ...s, askable: false } : s)) } : t));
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
 * down after a miss, topics with a miss first. A topic with passage lessons opens with its passage, and stays on it until
 * it is settled.
 */
export function nextStop(allTracks: readonly PlacementTrack[], answers: readonly PlacementAnswer[]): NextStop | null {
  if (answers.length >= MAX_QUESTIONS) return null;
  if (answers.length >= STOP_IF_NONE_RIGHT && !answers.some((a) => a.outcome === "right")) return null;

  const reading = openPassage(allTracks, answers);
  if (reading) return reading;
  const tracks = withoutSpentPassages(allTracks, answers);

  const lowered = missedTwoInARow(answers);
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
    const earlier = askableBetween(track, -1, track.stops.length).filter((i) => track.stops[i]!.band < 0);
    // Reading cannot be judged from the lessons beside it, so its passage comes first.
    const anchor = earlier.filter((i) => track.stops[i]!.passage).at(-1) ?? earlier.at(-1);
    // Nothing from an earlier class: the whole topic is new this year, so there is nothing to ask.
    if (anchor === undefined) return null;
    if (!lowered) return anchor;
    const lowerPassage = earlier.filter((i) => track.stops[i]!.passage && track.stops[i]!.band < track.stops[anchor]!.band).at(-1);
    return track.stops[anchor]!.passage ? (lowerPassage ?? anchor) : (stepDown(track, anchor) ?? anchor);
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
    // A passage already took two right answers.
    if (right.length !== 1 || missed.length > 0 || track.stops[known]!.passage) continue;
    const below = askableBetween(track, -1, known).at(-1);
    if (below !== undefined) return { track, stop: track.stops[below]! };
  }
  return null;
}

/** Whether the check will have a passage to read. */
export function asksPassage(tracks: readonly PlacementTrack[]): boolean {
  return tracks.some((t) => t.stops.some((s) => s.passage && s.askable && s.band < 0));
}

/** About how many questions there will be, for "Question 3 of about 12". */
export function expectedQuestions(tracks: readonly PlacementTrack[]): number {
  const asked = tracks.filter((t) => t.stops.some((s) => s.askable && s.band < 0));
  return Math.min(MAX_QUESTIONS, Math.max(asked.length * 2 + Number(asksPassage(tracks)), Math.min(MIN_QUESTIONS, askableCount(tracks))));
}

const askableCount = (tracks: readonly PlacementTrack[]) => tracks.reduce((n, t) => n + t.stops.filter((s) => s.askable).length, 0);

/** Enough earlier work, in enough topics, for a check to say anything. A thin subject simply has no check. */
export function canPlace(tracks: readonly PlacementTrack[]): boolean {
  const topics = tracks.filter((t) => t.stops.some((s) => s.askable && s.band < 0));
  return topics.length >= 3 && askableCount(tracks) >= 8;
}
