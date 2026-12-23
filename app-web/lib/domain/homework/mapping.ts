import { z } from "zod";
import { words } from "@/lib/domain/materials/reference";

/**
 * Which curriculum subtopic a homework question is about. Words first, pure and offline: the question's words, plus
 * names for the shape of its maths ("two equations in x and y" reads as simultaneous equations), against each
 * subtopic's name, its topic and its objectives, weighted by how rare each word is. A model then picks from the
 * best few, or says none fits; it can only choose an id it was given.
 */
export interface SubtopicEntry {
  id: string;
  name: string;
  topicName: string;
  subjectName: string;
  objectives: readonly string[];
}

export interface RankedSubtopic {
  id: string;
  score: number;
}

/** Names for the shape of a question's maths, so a bare equation still finds its subtopic. */
export function mathsFeatures(text: string): string[] {
  const t = text.replace(/\s+/g, " ");
  const out: string[] = [];
  const equations = (t.match(/=/g) ?? []).length;
  const hasX = /(?<![a-z\\])x(?![a-z])/i.test(t);
  const hasY = /(?<![a-z\\])y(?![a-z])/i.test(t);
  if (equations >= 2 && hasX && hasY) out.push("simultaneous equations");
  if (/[a-z]\s*(?:\^\s*\{?\s*2|²)/i.test(t) && equations >= 1) out.push("quadratic equations");
  if (/\\log|\blog\b|\bln\b/.test(t)) out.push("logarithms");
  if (/\\(?:sin|cos|tan)|\b(?:sin|cos|tan)\b/.test(t)) out.push("trigonometry trigonometric ratios");
  if (/\\sqrt|√/.test(t)) out.push("surds indices");
  if (/\\int|∫|\bintegrat/i.test(t)) out.push("integration");
  if (/\\frac\s*\{\s*d|\bdy\s*\/\s*dx|differentiat/i.test(t)) out.push("differentiation");
  if (/\\(?:le|ge|leq|geq)\b|[<>≤≥]/.test(t)) out.push("inequalities");
  if (/\\begin\{[pbv]?matrix|\bmatri(?:x|ces)\b|\bdeterminant/i.test(t)) out.push("matrices");
  if (/%|percent/i.test(t)) out.push("percentages");
  if (/\^\s*\{?\s*-?\d|\bindices\b|\bindex\b/i.test(t) && !out.includes("quadratic equations")) out.push("indices");
  if (equations === 1 && hasX && !hasY && out.length === 0) out.push("linear equations");
  return out;
}

const weightOf = { name: 3, topic: 1.5, objective: 1 } as const;

function bag(entry: SubtopicEntry): Map<string, number> {
  const out = new Map<string, number>();
  const add = (text: string, weight: number) => {
    for (const w of new Set(words(text))) out.set(w, Math.max(out.get(w) ?? 0, weight));
  };
  add(entry.name, weightOf.name);
  add(entry.topicName, weightOf.topic);
  for (const o of entry.objectives) add(o, weightOf.objective);
  return out;
}

export const stem = (w: string) => w.replace(/(?:ies|es|s|ing|ed|al)$/, "").slice(0, 7);

/**
 * The subtopics that best fit the question, best first. Each question word that a subtopic names adds that word's
 * weight there (name > topic > objective) times how rare the word is across all subtopics. Words are compared by a
 * short stem, so "equations" meets "equation" and "factorise" meets "factorisation".
 */
export function rankSubtopics(text: string, entries: readonly SubtopicEntry[], limit = 8): RankedSubtopic[] {
  const wanted = [...new Set([...words(text), ...mathsFeatures(text).flatMap(words)].map(stem))];
  if (wanted.length === 0 || entries.length === 0) return [];
  const bags = entries.map((entry) => {
    const stems = new Map<string, number>();
    for (const [w, weight] of bag(entry)) stems.set(stem(w), Math.max(stems.get(stem(w)) ?? 0, weight));
    return stems;
  });
  const df = new Map<string, number>();
  for (const b of bags) for (const s of b.keys()) df.set(s, (df.get(s) ?? 0) + 1);
  const n = entries.length;
  const ranked: RankedSubtopic[] = [];
  entries.forEach((entry, i) => {
    let score = 0;
    let nameHits = 0;
    for (const s of wanted) {
      const weight = bags[i]!.get(s);
      if (!weight) continue;
      score += weight * Math.log(1 + n / (df.get(s) ?? 1));
      if (weight === weightOf.name) nameHits += 1;
    }
    if (score > 0) ranked.push({ id: entry.id, score: score + nameHits * 0.5 });
  });
  return ranked.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)).slice(0, limit);
}

/** A word match is trusted on its own (no model) only when it is clearly ahead of the next. */
export function confidentMatch(ranked: readonly RankedSubtopic[]): string | null {
  const [first, second] = ranked;
  if (!first || first.score < 4) return null;
  return !second || first.score >= second.score * 1.25 ? first.id : null;
}

export const MAP_PROMPT_VERSION = "homework-map-v2";

export const mapSchema = z.object({
  picks: z.array(z.object({ question: z.number().int().min(1).max(40), subtopic: z.string().max(200).nullable(), topic: z.string().max(120).nullish() })).max(40),
});
export type MapReply = z.infer<typeof mapSchema>;

export const MAP_SYSTEM = [
  "You match each of a student's homework questions to the one curriculum subtopic it practises.",
  "For each question you get a numbered list of candidate subtopics. Pick the one the question is mainly about, by its id exactly as given, or null when none of them fits.",
  "The candidates were found by matching words, so they may all miss the point: a question on how long a kettle takes to boil a cup of water is about electrical energy, not about the water cycle. Judge by what a student must know to answer it, not by the words it shares. For every question also name in \"topic\" the school topic it is about, with its subject, in two to eight words (\"physics: electrical energy and power\"), as a syllabus would name it.",
  "Do not answer or solve the questions.",
  'Reply as {"picks": [{"question": 1, "subtopic": "<id or null>", "topic": "<subject: topic>"}]}, one entry per question.',
].join("\n");

/**
 * The model's choice for a question, from its pick and the topic it named, both already turned into rankings. The
 * candidates come from the question's own words and can miss the right subtopic altogether ("a ladder leans against a
 * wall"), so a named topic that points clearly elsewhere (half as strong again as the pick) wins.
 */
export function settlePick(pick: string | null, named: readonly RankedSubtopic[]): string | null {
  const best = named[0];
  if (!best || best.score < 8) return pick;
  if (!pick) return best.id;
  const picked = named.find((r) => r.id === pick)?.score ?? 0;
  return best.score >= picked * 1.5 ? best.id : pick;
}

/** The prompt for one batched call: each question with its candidates. Questions are fenced as data by the caller. */
export function mapPrompt(questions: ReadonlyArray<{ candidates: readonly SubtopicEntry[] }>): string {
  return questions
    .map((q, i) => {
      const options = q.candidates.map((c) => `  - ${c.id}: ${c.name} (${c.subjectName}, ${c.topicName})`).join("\n");
      return `Question ${i + 1} is in <question-${i + 1}>. Candidates:\n${options || "  (none)"}`;
    })
    .join("\n\n");
}

/**
 * The subtopic for one question, from the word ranking and the model's pick (undefined when no model answered).
 * The model may only choose a candidate; a pick of null is respected unless the words are confident on their own.
 */
export function decideMapping(
  ranked: readonly RankedSubtopic[],
  pick: string | null | undefined,
): { subtopicId: string; by: "model" | "match"; alternatives: string[] } | null {
  const ids = ranked.map((r) => r.id);
  const alternativesTo = (chosen: string) => ids.filter((id) => id !== chosen).slice(0, 3);
  if (pick && ids.includes(pick)) return { subtopicId: pick, by: "model", alternatives: alternativesTo(pick) };
  const words = confidentMatch(ranked);
  if (pick === undefined && !words && ids[0] && ranked[0]!.score >= 3) {
    // No model: the best word match is shown, with the others under "Not this?".
    return { subtopicId: ids[0], by: "match", alternatives: alternativesTo(ids[0]) };
  }
  return words ? { subtopicId: words, by: "match", alternatives: alternativesTo(words) } : null;
}
