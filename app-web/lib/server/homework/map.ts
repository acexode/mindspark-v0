import "server-only";
import { MAP_SYSTEM, decideMapping, mapPrompt, mapSchema, rankSubtopics, type RankedSubtopic, type SubtopicEntry } from "@/lib/domain/homework/mapping";
import type { HomeworkMapping } from "@/lib/domain/homework/types";
import type { StudentProfile } from "@/lib/domain/student/types";
import { runStructuredTask } from "@/lib/server/ai/structured";
import type { TutorProvider } from "@/lib/server/ai/providers";
import { entryById, levelEntries, ownEntries } from "./catalogue";

/**
 * Places each confirmed question in the curriculum: the word ranking over the student's own subjects (or, when
 * nothing there fits, every subject at their level), then one model call for all the questions together, which may
 * only choose among each question's candidates. With no model the word ranking decides alone, and a weak match is
 * left unmapped rather than guessed.
 */
const CANDIDATES = 8;

function rank(text: string, own: readonly SubtopicEntry[], all: () => readonly SubtopicEntry[]): RankedSubtopic[] {
  const mine = rankSubtopics(text, own, CANDIDATES);
  if (mine[0] && mine[0].score >= 3) return mine;
  const wider = rankSubtopics(text, all(), CANDIDATES);
  return (wider[0]?.score ?? 0) > (mine[0]?.score ?? 0) ? wider : mine;
}

export async function mapQuestions(
  texts: readonly string[],
  profile: Pick<StudentProfile, "selectedSubjectIds" | "educationLevel">,
  options: { providers?: readonly TutorProvider[] } = {},
): Promise<Array<HomeworkMapping | null>> {
  const own = ownEntries(profile);
  let everything: SubtopicEntry[] | null = null;
  const all = () => (everything ??= levelEntries(profile));
  const ranked = texts.map((text) => rank(text, own, all));

  const asking = ranked.map((r, i) => ({ i, r })).filter(({ r }) => r.length > 0);
  let picks: Map<number, string | null> | null = null;
  if (asking.length > 0) {
    const result = await runStructuredTask({
      task: "homework-map",
      schema: mapSchema,
      system: MAP_SYSTEM,
      prompt: mapPrompt(asking.map(({ r }) => ({ candidates: r.map((c) => entryById(c.id)).filter((e): e is SubtopicEntry => e !== null) }))),
      data: asking.map(({ i }, n) => ({ label: `question-${n + 1}`, text: texts[i]! })),
      maxTokens: 600,
      providers: options.providers,
    });
    if (result.ok) {
      picks = new Map();
      for (const pick of result.value.picks) {
        const at = asking[pick.question - 1];
        if (at) picks.set(at.i, pick.subtopic);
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
