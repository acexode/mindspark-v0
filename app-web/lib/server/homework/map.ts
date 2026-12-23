import "server-only";
import { MAP_SYSTEM, decideMapping, mapPrompt, mapSchema, rankSubtopics, settlePick, type RankedSubtopic, type SubtopicEntry } from "@/lib/domain/homework/mapping";
import type { HomeworkMapping } from "@/lib/domain/homework/types";
import type { StudentProfile } from "@/lib/domain/student/types";
import { runStructuredTask } from "@/lib/server/ai/structured";
import type { TutorProvider } from "@/lib/server/ai/providers";
import { rankByQuestions } from "@/lib/domain/homework/word-index";
import { entryById, isOtherHalf, levelEntries, ownEntries, wordIndex } from "./catalogue";

/**
 * Places each confirmed question in the curriculum: its words against our own practice questions (`word-index.ts`), the
 * student's subjects first unless another fits far better, then one model call for all the questions together, which may
 * only choose among each question's candidates. It also names the school topic, and those words are ranked
 * the same way, so a question whose own words mislead still finds its place, and the place always comes from the curriculum. With no model the word ranking decides alone, and a weak match is
 * left unmapped rather than guessed.
 */
type Mapped = Pick<StudentProfile, "selectedSubjectIds" | "educationLevel"> & Partial<Pick<StudentProfile, "classLevel">>;

const CANDIDATES = 8;

/** A subject the student does not take must fit this much better before a question is placed there. */
const ELSEWHERE = 1.6;
/** Lessons for the other half of school (junior or senior) come after the student's own on the same words. */
const OTHER_HALF = 0.75;

/** A question's own words, against the words of every practice question at the student's level. */
function rankQuestion(text: string, profile: Mapped): RankedSubtopic[] {
  const own = new Set(ownEntries(profile).map((e) => e.id));
  const all = rankByQuestions(text, wordIndex(profile))
    .map((r) => (isOtherHalf(r.id, profile.classLevel) ? { ...r, score: r.score * OTHER_HALF } : r))
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  const mine = all.filter((r) => own.has(r.id));
  const best = mine[0] && mine[0].score >= 3 && (all[0]?.score ?? 0) < mine[0].score * ELSEWHERE ? mine : all;
  return best.slice(0, CANDIDATES);
}

/** A topic named by the model, against the names in the curriculum. */
function rank(text: string, own: readonly SubtopicEntry[], all: () => readonly SubtopicEntry[]): RankedSubtopic[] {
  const mine = rankSubtopics(text, own, CANDIDATES);
  if (mine[0] && mine[0].score >= 3) return mine;
  const wider = rankSubtopics(text, all(), CANDIDATES);
  return (wider[0]?.score ?? 0) > (mine[0]?.score ?? 0) ? wider : mine;
}

export async function mapQuestions(
  texts: readonly string[],
  profile: Mapped,
  options: { providers?: readonly TutorProvider[] } = {},
): Promise<Array<HomeworkMapping | null>> {
  const own = ownEntries(profile);
  let everything: SubtopicEntry[] | null = null;
  const all = () => (everything ??= levelEntries(profile));
  const ranked = texts.map((text) => rankQuestion(text, profile));

  const asking = ranked.map((r, i) => ({ i, r })).filter(({ r }) => r.length > 0);
  let picks: Map<number, string | null> | null = null;
  if (asking.length > 0) {
    const result = await runStructuredTask({
      task: "homework-map",
      schema: mapSchema,
      system: MAP_SYSTEM,
      prompt: mapPrompt(asking.map(({ r }) => ({ candidates: r.map((c) => entryById(c.id)).filter((e): e is SubtopicEntry => e !== null) }))),
      data: asking.map(({ i }, n) => ({ label: `question-${n + 1}`, text: texts[i]! })),
      tier: "careful",
      maxTokens: 1_200,
      providers: options.providers,
    });
    if (result.ok) {
      picks = new Map();
      for (const pick of result.value.picks) {
        const at = asking[pick.question - 1];
        if (!at) continue;
        const named = pick.topic ? rank(pick.topic, own, all) : [];
        const chosen = settlePick(at.r.some((r) => r.id === pick.subtopic) ? pick.subtopic : null, named);
        // A place found by its name joins the candidates with its nearest neighbour; the word matches stay behind them, under "Not this?".
        if (chosen && !at.r.some((r) => r.id === chosen)) ranked[at.i] = [...named.slice(0, 2), ...at.r.filter((r) => !named.slice(0, 2).some((n) => n.id === r.id))];
        picks.set(at.i, chosen);
      }
    }
  }

  return ranked.map((r, i) => {
    // No model answered at all: undefined lets the word match stand on its own. A model that skipped a question: null.
    const pick = picks === null ? undefined : (picks.get(i) ?? null);
    const decided = decideMapping(r, pick);
    return decided ? { ...decided } : null;
  });
}
