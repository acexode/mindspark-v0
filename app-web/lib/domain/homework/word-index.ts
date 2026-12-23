import { words } from "@/lib/domain/materials/reference";
import { mathsFeatures, stem, type RankedSubtopic, type SubtopicEntry } from "./mapping";

/**
 * What each subtopic's own practice questions talk about. A homework question rarely names its topic ("a ladder leans
 * against a wall"), but the bank has thousands already filed under their subtopic, and those say "ladder" and "wall"
 * too. Each subtopic becomes one list of weighted words, from its name, aims and questions; a homework question goes
 * to the list it is closest to (cosine of tf-idf weights). Pure and offline.
 */
export interface WordIndex {
  /** How telling each word is: rare across subtopics is high. */
  idf: ReadonlyMap<string, number>;
  bySubtopic: ReadonlyMap<string, { weights: ReadonlyMap<string, number>; length: number }>;
}

/** How many questions' worth a word counts for when it is in the subtopic's name, an aim, or the topic's name. */
const NAME = 6;
const OBJECTIVE = 3;
const TOPIC = 2;

/** Cosine similarity (0 to 1) brought to the scale the other word ranking uses, so one set of limits serves both. */
const SCALE = 30;

const features = (text: string) => new Set([...words(text), ...mathsFeatures(text).flatMap(words)].map(stem));

export function buildWordIndex(entries: readonly SubtopicEntry[], questions: (subtopicId: string) => Iterable<string>): WordIndex {
  const counts = new Map<string, Map<string, number>>();
  const spread = new Map<string, number>();
  for (const entry of entries) {
    const own = new Map<string, number>();
    const add = (text: string, weight: number) => {
      for (const f of features(text)) own.set(f, (own.get(f) ?? 0) + weight);
    };
    add(entry.name, NAME);
    add(entry.topicName, TOPIC);
    for (const objective of entry.objectives) add(objective, OBJECTIVE);
    for (const text of questions(entry.id)) add(text, 1);
    for (const f of own.keys()) spread.set(f, (spread.get(f) ?? 0) + 1);
    counts.set(entry.id, own);
  }
  const idf = new Map([...spread].map(([f, n]) => [f, Math.log(1 + entries.length / n)]));
  const bySubtopic = new Map<string, { weights: Map<string, number>; length: number }>();
  for (const [id, own] of counts) {
    const weights = new Map<string, number>();
    let squares = 0;
    for (const [f, n] of own) {
      const weight = (1 + Math.log(n)) * idf.get(f)!;
      weights.set(f, weight);
      squares += weight * weight;
    }
    bySubtopic.set(id, { weights, length: Math.sqrt(squares) || 1 });
  }
  return { idf, bySubtopic };
}

/** Every subtopic that shares a telling word with the question, best first. Words the curriculum never uses are ignored. */
export function rankByQuestions(text: string, index: WordIndex): RankedSubtopic[] {
  const asked = [...features(text)].flatMap((f) => {
    const weight = index.idf.get(f);
    return weight ? [[f, weight] as const] : [];
  });
  const length = Math.sqrt(asked.reduce((sum, [, weight]) => sum + weight * weight, 0)) || 1;
  const ranked: RankedSubtopic[] = [];
  for (const [id, own] of index.bySubtopic) {
    let shared = 0;
    for (const [f, weight] of asked) shared += (own.weights.get(f) ?? 0) * weight;
    if (shared > 0) ranked.push({ id, score: (SCALE * shared) / (own.length * length) });
  }
  return ranked.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
}
