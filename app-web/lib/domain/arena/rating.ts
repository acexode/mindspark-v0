import type { MasteryMap } from "@/lib/domain/mastery/mastery";
import type { DuelOutcome, SubjectRating } from "./types";

/**
 * Elo-style ratings, one per subject. 1000 is where a student with no evidence starts; mastery moves the start so a
 * strong student is not fed easy opponents for ten games. The scale is the usual one: a 400-point gap means the
 * stronger side is expected to score about 91% against the weaker.
 */
export const START_RATING = 1000;
export const RATING_FLOOR = 100;
/** New ratings move faster, so they settle in a handful of games. */
export const K_NEW = 40;
export const K_SETTLED = 24;
export const SETTLED_AFTER = 10;

/** How far a topic's mastery may pull the rating used for it away from the subject's. */
export const TOPIC_SPREAD = 150;
/** The opponent is drawn within this many points of the student, either side. */
export const OPPONENT_SPREAD = 60;

/** Average mastery over the subtopics that have evidence; `evidence` is how many had any. */
export interface PractisedMastery {
  score: number;
  evidence: number;
}

/** Mastery averaged over only the subtopics practised, so an untouched subtopic does not read as a weak one. */
export function practisedMastery(mastery: MasteryMap, subtopicIds: string[]): PractisedMastery {
  const practised = subtopicIds.map((id) => mastery[id]).filter((r) => r && r.evidenceCount > 0);
  if (practised.length === 0) return { score: 0, evidence: 0 };
  return { score: Math.round(practised.reduce((n, r) => n + r!.score, 0) / practised.length), evidence: practised.length };
}

/** Expected score (0 to 1) of a side rated `a` against one rated `b`. */
export function expectedScore(a: number, b: number): number {
  return 1 / (1 + 10 ** ((b - a) / 400));
}

/** A first rating from mastery: no evidence starts at 1000; mastery 0 to 100 maps to 700 to 1300. */
export function initialRating(mastery: PractisedMastery): number {
  if (mastery.evidence === 0) return START_RATING;
  return Math.round(700 + 6 * clamp(mastery.score, 0, 100));
}

/**
 * The rating used for one topic: the subject rating, nudged by how this topic's mastery compares with the
 * subject's, so a duel on a weak topic is pitched lower than one on a strong topic.
 */
export function topicRating(subjectRating: number, topic: PractisedMastery, subject: PractisedMastery): number {
  if (topic.evidence === 0 || subject.evidence === 0) return subjectRating;
  return Math.round(subjectRating + clamp(4 * (topic.score - subject.score), -TOPIC_SPREAD, TOPIC_SPREAD));
}

/** The opponent's rating: near the student's, the offset taken from the match's random stream. */
export function opponentRating(playerRating: number, random: number): number {
  return Math.max(RATING_FLOOR, Math.round(playerRating + (random * 2 - 1) * OPPONENT_SPREAD));
}

export function kFactor(games: number): number {
  return games < SETTLED_AFTER ? K_NEW : K_SETTLED;
}

const OUTCOME_SCORE: Record<DuelOutcome, number> = { win: 1, draw: 0.5, loss: 0 };

/** The rating change for one duel. Rounded to whole points; never takes a rating below the floor. */
export function ratingChange(player: number, opponent: number, outcome: DuelOutcome, games: number): number {
  const delta = Math.round(kFactor(games) * (OUTCOME_SCORE[outcome] - expectedScore(player, opponent)));
  return Math.max(RATING_FLOOR, player + delta) - player;
}

/**
 * The subject's rating record after one duel. The change is worked out from the rating the duel was pitched at (the
 * topic's, see `topicRating`) and applied to the subject's. `start` is used when the subject has no record yet.
 */
export function applyDuel(current: SubjectRating | undefined, start: number, pitchedAt: number, opponent: number, outcome: DuelOutcome, at: string): SubjectRating {
  const base: SubjectRating = current ?? { rating: start, games: 0, wins: 0, draws: 0, losses: 0, peak: start, lastAt: at };
  const rating = Math.max(RATING_FLOOR, base.rating + ratingChange(pitchedAt, opponent, outcome, base.games));
  return {
    rating,
    games: base.games + 1,
    wins: base.wins + (outcome === "win" ? 1 : 0),
    draws: base.draws + (outcome === "draw" ? 1 : 0),
    losses: base.losses + (outcome === "loss" ? 1 : 0),
    peak: Math.max(base.peak, rating),
    lastAt: at,
  };
}

/** Plain words for a rating, so the number is never shown alone. */
export function ratingBand(rating: number): string {
  if (rating < 850) return "Finding your feet";
  if (rating < 1000) return "Getting there";
  if (rating < 1150) return "Solid";
  if (rating < 1300) return "Strong";
  return "Formidable";
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}
