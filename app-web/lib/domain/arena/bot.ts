import type { Rng } from "@/lib/domain/utme/random";
import { expectedScore } from "./rating";
import type { BotTurn } from "./types";

/**
 * The computer opponent. Every answer it gives is decided before the match from the match's seed, so the same
 * match always plays the same way, and the server can check the student's progress against a fixed plan.
 *
 * Accuracy: a question has a rating by difficulty, and the bot's chance of getting it right is the Elo expected
 * score of its rating against the question's, kept between 15% and 95% so it is never hopeless or perfect.
 * Speed: a base time by difficulty, faster for a stronger bot, with some natural spread.
 */
export const QUESTION_RATING: Record<1 | 2 | 3, number> = { 1: 700, 2: 900, 3: 1100 };
const BASE_MS: Record<1 | 2 | 3, number> = { 1: 7_000, 2: 10_000, 3: 14_000 };
const MIN_BOT_MS = 1_800;

export interface BotQuestion {
  difficulty: number;
  limitMs: number;
}

function level(difficulty: number): 1 | 2 | 3 {
  return difficulty === 1 || difficulty === 3 ? difficulty : 2;
}

export function botAccuracy(botRating: number, difficulty: number): number {
  const p = expectedScore(botRating, QUESTION_RATING[level(difficulty)]);
  return Math.min(0.95, Math.max(0.15, p));
}

/** A standard normal draw from two uniform ones (Box–Muller). */
function normal(rng: Rng): number {
  const u = Math.max(rng(), 1e-9);
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function planBot(botRating: number, questions: BotQuestion[], rng: Rng): BotTurn[] {
  const speed = 10 ** ((1000 - botRating) / 2000);
  return questions.map((q) => {
    const correct = rng() < botAccuracy(botRating, q.difficulty);
    const raw = BASE_MS[level(q.difficulty)] * speed * Math.exp(0.3 * normal(rng));
    const ms = Math.round(Math.min(q.limitMs - 600, Math.max(MIN_BOT_MS, raw)) / 100) * 100;
    return { correct, ms };
  });
}
