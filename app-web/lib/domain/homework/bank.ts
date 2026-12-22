import type { Question } from "@/lib/content/schema";
import type { MasteryRecord } from "@/lib/domain/mastery/mastery";
import { isSameQuestion } from "./similar";

/**
 * Bank questions offered beside a homework question: two to check understanding first, then a few to practise.
 * Only reviewed (published) questions that mark themselves, never one that reads like the homework itself.
 * Answered through the ordinary practice action, so they count exactly like practice.
 */
export const CHECK_COUNT = 2;
export const PRACTICE_COUNT = 3;
/** Below this mastery (or with no answers yet) a quick check is offered before help. */
export const CHECK_BELOW = 40;

export function needsCheck(record: MasteryRecord | undefined): boolean {
  return !record || record.evidenceCount === 0 || record.score < CHECK_BELOW;
}

export function eligible(questions: readonly Question[], homework: string): Question[] {
  return questions.filter(
    (q) =>
      q.provenance.reviewStatus === "published" &&
      (q.type === "mcq" || q.type === "true_false") &&
      !q.passageId &&
      !q.media &&
      !isSameQuestion(homework, q.stem),
  );
}

function hash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619) >>> 0;
  return h;
}

/**
 * `count` questions, unanswered first, easier first for a check; a seeded order within that, so the same session
 * always offers the same questions.
 */
export function pickBank(
  pool: readonly Question[],
  options: { count: number; seed: string; answered?: readonly string[]; exclude?: readonly string[]; easyFirst?: boolean },
): string[] {
  const seen = new Set(options.answered ?? []);
  const skip = new Set(options.exclude ?? []);
  return pool
    .filter((q) => !skip.has(q.id))
    .map((q) => ({ q, fresh: seen.has(q.id) ? 1 : 0, level: options.easyFirst ? q.difficulty : 0, order: hash(`${options.seed}:${q.id}`) }))
    .sort((a, b) => a.fresh - b.fresh || a.level - b.level || a.order - b.order)
    .slice(0, options.count)
    .map(({ q }) => q.id);
}
