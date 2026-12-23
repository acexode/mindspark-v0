import { shuffled, type Rng } from "@/lib/domain/utme/random";

/** Choosing a class test's questions: spread over what the teacher picked, a fair mix of hard and easy, nothing twice. */
export interface PoolQuestion {
  id: string;
  subtopicId: string;
  difficulty: number;
  stem: string;
}

export const MIN_QUESTIONS = 5;
export const MAX_QUESTIONS = 50;

/** Out of ten: a class test should mostly show who has learnt the topic, with a few questions that stretch. */
const DIFFICULTY_WEIGHT: Record<number, number> = { 1: 4, 2: 4, 3: 2 };

const sameWords = (stem: string) => stem.toLowerCase().replace(/[^a-z0-9]+/g, "");

interface PickInput {
  pool: readonly PoolQuestion[];
  /** In course order; the paper the teacher previews follows it. */
  subtopicIds: readonly string[];
  count: number;
  /** Questions this class has had in a test before: used only when there is nothing else. */
  seen: ReadonlySet<string>;
  rng: Rng;
}

/** Takes from each subtopic in turn, so ten questions on five subtopics are two each. May return fewer than `count`. */
export function pickQuestions({ pool, subtopicIds, count, seen, rng }: PickInput): string[] {
  const buckets = new Map(subtopicIds.map((id) => [id, [] as PoolQuestion[]]));
  for (const q of shuffled(pool, rng)) buckets.get(q.subtopicId)?.push(q);

  const chosen: PoolQuestion[] = [];
  const stems = new Set<string>();
  const used: Record<number, number> = {};
  const takeFrom = (bucket: PoolQuestion[]): boolean => {
    const free = bucket.filter((q) => !stems.has(sameWords(q.stem)));
    if (free.length === 0) return false;
    const load = (q: PoolQuestion) => (used[q.difficulty] ?? 0) / (DIFFICULTY_WEIGHT[q.difficulty] ?? 1);
    const best = free.reduce((a, b) => (Number(seen.has(a.id)) - Number(seen.has(b.id)) || load(a) - load(b)) <= 0 ? a : b);
    bucket.splice(bucket.indexOf(best), 1);
    stems.add(sameWords(best.stem));
    used[best.difficulty] = (used[best.difficulty] ?? 0) + 1;
    chosen.push(best);
    return true;
  };

  let turn = shuffled([...buckets.values()], rng);
  while (chosen.length < count && turn.length > 0) turn = turn.filter((bucket) => chosen.length >= count || takeFrom(bucket));

  const place = new Map(subtopicIds.map((id, i) => [id, i]));
  return chosen.sort((a, b) => place.get(a.subtopicId)! - place.get(b.subtopicId)! || a.difficulty - b.difficulty).map((q) => q.id);
}

interface SwapInput {
  pool: readonly PoolQuestion[];
  questionIds: readonly string[];
  replaced: readonly string[];
  id: string;
  seen: ReadonlySet<string>;
  rng: Rng;
}

/**
 * Another question for the same place: the same subtopic, as near as possible in difficulty. Null when the subtopic has
 * none left, which is better said than hidden behind a question on something else.
 */
export function swapQuestion({ pool, questionIds, replaced, id, seen, rng }: SwapInput): string | null {
  const old = pool.find((q) => q.id === id);
  if (!old || !questionIds.includes(id)) return null;
  const out = new Set([...questionIds, ...replaced]);
  const stems = new Set(pool.filter((q) => out.has(q.id)).map((q) => sameWords(q.stem)));
  const free = shuffled(pool, rng).filter((q) => q.subtopicId === old.subtopicId && !out.has(q.id) && !stems.has(sameWords(q.stem)));
  if (free.length === 0) return null;
  const cost = (q: PoolQuestion) => Number(seen.has(q.id)) * 10 + Math.abs(q.difficulty - old.difficulty);
  return free.reduce((a, b) => (cost(a) <= cost(b) ? a : b)).id;
}

/** A sensible time limit to start from: a minute and a half a question, to the nearest five minutes. */
export function suggestedMinutes(count: number): number {
  return Math.max(5, Math.round((count * 1.5) / 5) * 5);
}
