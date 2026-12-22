/**
 * MindSpark Arena, offline part (plan 6.2): duels against a computer opponent, personal-best runs and the weekly
 * tournament. These are the shapes kept on the profile (`StudentProfile.arena`) and in a match session. Ratings and
 * results are written only by the server.
 */

export type ArenaMode = "duel" | "best" | "weekly";
export type DuelOutcome = "win" | "draw" | "loss";

/** What the student asks for: a duel or a run on a topic, or this week's set in a subject. */
export type StartRequest = { mode: "duel" | "best"; subjectId: string; topicId: string } | { mode: "weekly"; subjectId: string };

/** One subject's Elo-style rating. Private: shown only to the student unless they choose to print it. */
export interface SubjectRating {
  rating: number;
  games: number;
  wins: number;
  draws: number;
  losses: number;
  peak: number;
  lastAt: string;
}

/** The best run on a topic: most right first, then the shorter time. */
export interface PersonalBest {
  score: number;
  total: number;
  /** Time spent answering, from the server's clock, summed over the run. */
  ms: number;
  at: string;
  runs: number;
  matchId: string;
}

/** A week's tournament in one subject. The first finished attempt is the one on the card; later ones are practice. */
export interface WeeklyEntry {
  week: string;
  subjectId: string;
  classLevel: string;
  setCode: string;
  score: number;
  total: number;
  ms: number;
  at: string;
  matchId: string;
  /** Finished attempts this week, the counted one included. */
  attempts: number;
}

/** One finished match, for the Arena home's "Recent" list. */
export interface ArenaRecent {
  matchId: string;
  mode: ArenaMode;
  subjectId: string;
  topicId?: string;
  score: number;
  total: number;
  opponentScore?: number;
  outcome?: DuelOutcome;
  ratingChange?: number;
  at: string;
}

export interface ArenaState {
  ratings: Record<string, SubjectRating>;
  /** Keyed by topic id. */
  bests: Record<string, PersonalBest>;
  /** Keyed by `weeklyKey(week, subjectId)`. */
  weekly: Record<string, WeeklyEntry>;
  /** Newest first, at most RECENT_KEPT. */
  recent: ArenaRecent[];
}

/** The computer opponent's name. Always the same, and plainly a computer: the Arena has no free-text names. */
export const BOT_NAME = "Spark";

export const RECENT_KEPT = 30;
export const WEEKLY_KEPT = 60;

export const EMPTY_ARENA: ArenaState = { ratings: {}, bests: {}, weekly: {}, recent: [] };

/** Reads a stored (possibly older or partial) arena block safely. */
export function readArena(value: unknown): ArenaState {
  if (!value || typeof value !== "object") return EMPTY_ARENA;
  const v = value as Partial<ArenaState>;
  const obj = <T>(x: unknown): Record<string, T> => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, T>) : {});
  return {
    ratings: obj<SubjectRating>(v.ratings),
    bests: obj<PersonalBest>(v.bests),
    weekly: obj<WeeklyEntry>(v.weekly),
    recent: Array.isArray(v.recent) ? v.recent : [],
  };
}

/* ------------------------------------------------------------- a match */

/** The opponent's answer to one question, decided on the server from the match seed before the match starts. */
export interface BotTurn {
  correct: boolean;
  /** When the opponent answers, counted from the end of the reading grace. */
  ms: number;
}

export interface ArenaTurn {
  questionId: string;
  /** Option ids in the order shown (seeded, so a weekly set looks the same on every laptop). */
  order: string[];
  /** Reading grace and answer time for this question, fixed when the match is made. */
  graceMs: number;
  limitMs: number;
  /** Server time the question was first shown. */
  shownAt?: string;
  /** Server time the answer arrived (or the turn was closed as out of time). */
  closedAt?: string;
  optionId?: string;
  correct?: boolean;
  /** Answer time after the reading grace, capped at the limit. */
  ms?: number;
  timedOut?: boolean;
  /** True once the answer has gone to mastery and the evidence log, so it counts exactly once. */
  recorded?: boolean;
}

export interface MatchResult {
  score: number;
  total: number;
  ms: number;
  opponentScore?: number;
  opponentMs?: number;
  outcome?: DuelOutcome;
  ratingBefore?: number;
  ratingAfter?: number;
  /** Personal best: whether this run beat the previous one (or was the first). */
  newBest?: boolean;
  previousBest?: { score: number; total: number; ms: number };
  /** Weekly: whether this attempt is the one on the card. */
  counted?: boolean;
  /** The student left before answering enough to count: nothing rated, no best. */
  abandoned?: boolean;
}

export interface ArenaMatch {
  id: string;
  mode: ArenaMode;
  subjectId: string;
  topicId?: string;
  classLevel: string;
  /** Weekly only. */
  week?: string;
  setCode?: string;
  startedAt: string;
  /** After this the match can no longer be played; the store's "active" check uses it. */
  deadline: string;
  turns: ArenaTurn[];
  /** Duel only. The plan stays on the server; the browser learns one turn at a time. */
  bot?: { rating: number; turns: BotTurn[] };
  /** The student's rating for this topic when the match was made (duel only). */
  playerRating?: number;
  /** The subject rating to start from if the subject had none when the match was made (duel only). */
  subjectStart?: number;
  submittedAt?: string;
  result?: MatchResult;
}
