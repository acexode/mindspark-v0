import explainCases from "./cases/explain.json";
import theoryCases from "./cases/theory.json";
import { getChallenge } from "@/lib/content/challenges";
import { getLesson, getSubtopic } from "@/lib/content/loader";
import { buildSpec, lessonText } from "@/lib/domain/teach-back/spec";
import type { Marking } from "@/lib/domain/teach-back/types";
import { markTheoryAnswer } from "@/lib/server/ai/theory-marking";
import type { AiFeature } from "@/lib/domain/ai-usage/limits";
import { challengeText, explainSpec } from "@/lib/server/challenges/explain";
import { markExplanation } from "@/lib/server/teach-back/mark";
import type { Check, CheckedFeature } from "./types";

/** Right when every guide point is judged as a careful examiner would judge it. */
const theory = (feature: AiFeature): CheckedFeature => ({
  name: feature,
  tier: "careful",
  checks: () =>
    theoryCases
      .filter((c) => c.feature === feature)
      .map((c): Check => ({
        id: c.id,
        trap: Boolean(c.trap),
        run: async (providers) => {
          const { marking } = await markTheoryAnswer(c, feature, { providers });
          if (!marking) return { right: false, notes: ["no marking"], detail: null };
          const slips = c.met.flatMap((want, i) => (marking.points[i]!.met === want ? [] : [`point ${i + 1} ${want ? "refused" : "given"}`]));
          return { right: slips.length === 0, score: [c.met.length - slips.length, c.met.length], notes: slips, detail: marking };
        },
      })),
});

/** Right when points explained are not called missing, points not explained are not called covered, and only false statements are flagged. */
function judge(marking: Marking, c: (typeof explainCases)[number]): { notes: string[]; of: number } {
  const status = new Map(marking.points.map((p) => [p.id, p.status]));
  const notes: string[] = [];
  for (const id of c.covered) if (status.get(id) !== "covered") notes.push(`${id} ${status.get(id)}, was explained`);
  for (const id of c.notCovered ?? []) if (status.get(id) === "covered") notes.push(`${id} covered, was not`);
  const about = c.wrongAbout ? new RegExp(c.wrongAbout, "i") : null;
  const real = marking.incorrect.filter((i) => about?.test(i.text));
  for (const i of marking.incorrect) if (!about?.test(i.text)) notes.push(`called wrong: "${i.text}"`);
  if (real.length < c.wrong) notes.push(`${c.wrong - real.length} of ${c.wrong} mistakes missed`);
  return { notes, of: c.covered.length + (c.notCovered?.length ?? 0) + Math.max(1, c.wrong) };
}

const explain = (name: string, which: (c: (typeof explainCases)[number]) => boolean): CheckedFeature => ({
  name,
  tier: "careful",
  checks: () =>
    explainCases.filter(which).map((c): Check => ({
      id: c.id,
      trap: Boolean(c.trap),
      run: async (providers) => {
        const challenge = c.challenge ? getChallenge(`sec.challenge.${c.challenge}`) : null;
        const found = c.subtopic ? getSubtopic(c.subtopic) : null;
        const lesson = c.subtopic ? getLesson(c.subtopic) : undefined;
        const spec = challenge ? explainSpec(challenge) : found ? buildSpec(found.subtopic, lesson ?? undefined, "a JSS1 student", true) : null;
        if (!spec) throw new Error(`No spec for ${c.id}`);
        const outcome = await markExplanation({ spec, answer: c.answer, lesson: challenge ? challengeText(challenge) : lessonText(lesson ?? undefined), audience: "a JSS1 student", providers });
        if (!outcome.ok || outcome.marking.mode !== "ai") return { right: false, notes: ["no model marking"], detail: outcome };
        const { notes, of } = judge(outcome.marking, c);
        return { right: notes.length === 0, score: [Math.max(0, of - notes.length), of], notes, detail: outcome };
      },
    })),
});

export const markingFeatures: CheckedFeature[] = [
  theory("theory-marking"),
  theory("lab-marking"),
  explain("teachback-mark", (c) => Boolean(c.subtopic)),
  explain("challenge-explain", (c) => Boolean(c.challenge)),
];
