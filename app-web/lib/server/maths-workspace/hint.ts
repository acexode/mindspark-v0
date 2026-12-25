import "server-only";
import { generateText } from "ai";
import { getMisconception, getSubtopic } from "@/lib/content/loader";
import type { LimitKind } from "@/lib/domain/ai-usage/limits";
import { limitLine } from "@/lib/domain/ai-usage/wording";
import type { WorkCheck } from "@/lib/domain/maths-workspace/check";
import { quickHint, type WorkspaceHint } from "@/lib/domain/maths-workspace/hints";
import type { KeyedProblem } from "@/lib/domain/maths-workspace/problems";
import { buildHintMessage, cleanHint, hintGivesAway } from "@/lib/domain/maths-workspace/tutor-hint";
import { curriculumOf } from "@/lib/domain/student/curriculum";
import { buildSystemPrompt } from "@/lib/domain/tutor/prompt";
import type { TutorContext } from "@/lib/domain/tutor/fallback";
import { failureNote } from "@/lib/domain/tutor/provider-errors";
import { tutorProviders, type TutorProvider } from "@/lib/server/ai/providers";
import { resolveCloudModel } from "@/lib/server/ai/cloud-models";
import { meter } from "@/lib/server/ai/usage/meter";
import { readProfileOrDefault } from "@/lib/server/profile/store";
import { getTutorKey } from "@/lib/server/profile/tutor-key-store";

/**
 * One hint for the workspace. The tutor is asked first, in hint mode, on the reply model and through the usage
 * meter; with no model, over the allowance, after a failure, or when its reply gives a solution away, the quick hint
 * (from the slip found, or the shape of the line) is used instead. The student is told which kind they got.
 */
export type { WorkspaceHint };

const HINT_TIMEOUT_MS = 20_000;

async function hintContext(problem: KeyedProblem): Promise<TutorContext> {
  const profile = await readProfileOrDefault();
  const entry = problem.subtopicId ? getSubtopic(problem.subtopicId) : null;
  return {
    ageBand: profile.ageBand,
    educationLevel: profile.educationLevel,
    curriculum: curriculumOf(profile),
    subjectName: entry?.subject.name ?? "Mathematics",
    topicName: entry?.topic.name,
    subtopicName: entry?.subtopic.name,
    objectives: entry?.subtopic.objectives.map((o) => o.text) ?? [],
    alternateExplanation: false,
    surface: "practice",
    mode: "hint",
    subtopicId: entry?.subtopic.id,
  };
}

async function providers(): Promise<{ list: TutorProvider[]; limited: LimitKind | null }> {
  const key = (await getTutorKey()) ?? undefined;
  const model = key ? await resolveCloudModel(key) : undefined;
  const metered = await meter("workspace-hint", tutorProviders(process.env, key, model, "reply"));
  return { list: metered.providers, limited: metered.limited };
}

export async function askTutorForHint(
  problem: KeyedProblem,
  lines: readonly string[],
  check: WorkCheck,
  options: { providers?: readonly TutorProvider[] } = {},
): Promise<{ text: string } | { text: null; limited: LimitKind | null }> {
  const { list, limited } = options.providers ? { list: [...options.providers], limited: null } : await providers();
  if (list.length === 0) return { text: null, limited };

  const system = buildSystemPrompt(await hintContext(problem));
  const prompt = buildHintMessage(problem, lines, check);
  for (const provider of list) {
    try {
      const { text } = await generateText({
        model: provider.model,
        system,
        prompt,
        maxTokens: 220,
        temperature: 0.3,
        maxRetries: 0,
        abortSignal: AbortSignal.timeout(Math.min(provider.timeoutMs, HINT_TIMEOUT_MS)),
      });
      const hint = cleanHint(text);
      if (!hint) continue;
      // A reply that states a solution is never shown: the quick hint is used instead.
      if (hintGivesAway(hint, problem)) {
        console.warn("[workspace-hint] reply gave the answer away; using the quick hint.");
        return { text: null, limited: null };
      }
      return { text: hint };
    } catch (error) {
      console.warn(`[workspace-hint] ${failureNote(provider.name, error, provider.modelId)}`);
    }
  }
  return { text: null, limited };
}

/** The checker names slips by the Mathematics catalogue; a subject with the same entry in a catalogue of its own uses that. */
function inOwnSubject(problem: KeyedProblem, id: string) {
  const subject = problem.subtopicId?.split(".").slice(0, 2).join(".");
  return (subject && getMisconception(`${subject}.mc.${id.split(".mc.")[1]}`)) || getMisconception(id);
}

export async function workspaceHint(
  problem: KeyedProblem,
  lines: readonly string[],
  check: WorkCheck,
  options: { providers?: readonly TutorProvider[] } = {},
): Promise<WorkspaceHint> {
  const quick = quickHint(problem, lines, check);
  const misconception = quick.misconceptionId ? inOwnSubject(problem, quick.misconceptionId) : null;
  const named = misconception ? { name: misconception.name, explanation: misconception.studentWording } : undefined;

  const tutor = await askTutorForHint(problem, lines, check, options);
  if (tutor.text) return { source: "tutor", text: tutor.text, misconception: named };
  return {
    source: "quick",
    text: quick.text,
    misconception: named,
    notice: "limited" in tutor && tutor.limited ? limitLine(tutor.limited, "workspace") : undefined,
  };
}
