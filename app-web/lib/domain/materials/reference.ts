/**
 * Course content that already exists in Mindspark is a better source for a study guide than the model's memory.
 * These helpers match a topic the student typed to a subtopic by its words. Pure: names in, a match out.
 */
const STOP = new Set("the a an and or of to in on for is are was were be it this that with as by at from how what why introduction basics basic overview principles".split(" "));

export const words = (text: string) => text.toLowerCase().match(/[a-z0-9]{3,}/g)?.filter((w) => !STOP.has(w)) ?? [];

export interface Candidate<T> {
  value: T;
  /** Names that describe it, e.g. the subtopic name, its topic name. */
  names: string[];
}

export interface Match<T> {
  value: T;
  score: number;
}

/**
 * The candidate whose names cover most of the typed topic's words. A match needs every distinctive word of a short topic,
 * or at least 75% of a long one, so "heart failure" does not match a subtopic that only says "heart".
 */
export function bestMatch<T>(topic: string, candidates: Candidate<T>[]): Match<T> | null {
  const wanted = [...new Set(words(topic))];
  if (wanted.length === 0) return null;
  let best: Match<T> | null = null;
  for (const candidate of candidates) {
    const have = new Set(candidate.names.flatMap(words));
    const hits = wanted.filter((w) => have.has(w) || [...have].some((h) => h.startsWith(w) || w.startsWith(h))).length;
    const score = hits / wanted.length;
    const needed = wanted.length <= 3 ? 1 : 0.75;
    if (score >= needed && (!best || score > best.score)) best = { value: candidate.value, score };
  }
  return best;
}
