/**
 * MindSpark Arena, offline part (plan 6.2): battles against Blackout (the computer opponent) for a city's lights,
 * two players on one laptop, personal-best runs and the weekly tournament. These are the shapes kept on the profile (`StudentProfile.arena`) and in a match session. Ratings and
 * results are written only by the server.
 */

/** "versus" is two players sharing one laptop: played for fun, so it is never rated and never counts as practice. */
export type ArenaMode = "duel" | "versus" | "best" | "weekly";
export type DuelOutcome = "win" | "draw" | "loss";

/**
 * Gear is earned by two right answers in a row and used on the next question. The Inverter keeps the city lit if
 * Blackout is right; the Generator doubles the light of a right answer.
 */
export type Gear = "inverter" | "generator";
export const GEARS: readonly Gear[] = ["inverter", "generator"];

/** How much of a topic's city is lit on the student's map, 0 to 100. It only ever goes up. */
export interface CityLight {
  light: number;
  wins: number;
  at: string;
}

/** What the student asks for: a duel or a run on a topic, or this week's set in a subject. */
export type StartRequest = { mode: "duel" | "versus" | "best"; subjectId: string; topicId: string } | { mode: "weekly"; subjectId: string };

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
  /** The student's map: light won back per topic id. */
  grid: Record<string, CityLight>;
  /** Live worlds, keyed by world id. */
  worlds: Record<string, WorldRecord>;
}

/** What a student has done in one live world. `best` and `total` are in the world's own measure (metres, trees…). */
export interface WorldRecord {
  games: number;
  wins: number;
  best: number;
  total: number;
  at: string;
}

/** The computer opponent's name. Always the same, and plainly a computer: the Arena has no free-text names. */
export const BOT_NAME = "Blackout";

export const RECENT_KEPT = 30;
export const WEEKLY_KEPT = 60;

export const EMPTY_ARENA: ArenaState = { ratings: {}, bests: {}, weekly: {}, recent: [], grid: {}, worlds: {} };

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
    grid: obj<CityLight>(v.grid),
    worlds: obj<WorldRecord>(v.worlds),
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
  /** Blocks of light a right answer is worth: 2 in a storm round. Missing means 1. */
  worth?: number;
  /** Gear used on this question, fixed when it is first shown (duel only). */
  gear?: Gear;
  /** Versus only: what each player locked in, and who was quicker. */
  versus?: { a?: string; b?: string; aRight: boolean; bRight: boolean; first?: "a" | "b" };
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
  /** Blocks of light each side won (duel and versus). These decide the match; `score` stays the number right. */
  light?: number;
  opponentLight?: number;
  /** The topic's city on the student's map before and after this match. */
  cityBefore?: number;
  cityAfter?: number;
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
