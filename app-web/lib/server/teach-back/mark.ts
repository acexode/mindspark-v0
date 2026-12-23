import "server-only";
import { aiMarkingSchema, markingPrompt, markingSystem, mergeMarking } from "@/lib/domain/teach-back/ai";
import { quickCheck } from "@/lib/domain/teach-back/quick-check";
import { applyErrors } from "@/lib/domain/teach-back/result";
import type { Marking, TeachBackSpec } from "@/lib/domain/teach-back/types";
import type { AiFeature, LimitKind } from "@/lib/domain/ai-usage/limits";
import { limitMessage } from "@/lib/domain/ai-usage/wording";
import { runStructuredTask, type StructuredTask } from "@/lib/server/ai/structured";

export interface MarkInput {
  spec: TeachBackSpec;
  answer: string;
  /** The lesson's own words (`lessonText`), so the model judges against what we taught. */
  lesson: string;
  audience: string;
  /** Tests pass fake providers; otherwise the student's own. */
  providers?: StructuredTask<unknown>["providers"];
  /** The usage meter's feature; a challenge's closing explanation is marked the same way under its own name. */
  task?: AiFeature;
}

/** `limited`: the model was left out because today's allowance was used up, so the quick check marked it. */
export type MarkOutcome = { ok: true; marking: Marking; modelFollowUp?: string; limited?: LimitKind } | { ok: false; message: string };

/**
 * Marks an explanation: the quick check always runs; a model, online first when one is configured, then refines it. With written key
 * points the quick check is the fallback when no model answers. With points built from objectives there is no
 * quick check, so no model means no marking (the page hides the feature then, but a model can stop mid-session).
 */
export async function markExplanation({ spec, answer, lesson, audience, providers, task = "teachback-mark" }: MarkInput): Promise<MarkOutcome> {
  const baseline = quickCheck(spec, answer);
  const ai = await runStructuredTask({
    task,
    schema: aiMarkingSchema,
    system: markingSystem(audience),
    prompt: markingPrompt(spec, lesson),
    data: [{ label: "answer", text: answer }],
    order: "online-first",
    maxTokens: 1_800,
    tier: "careful",
    temperature: 0,
    providers,
  });
  if (ai.ok) {
    return { ok: true, marking: applyErrors(mergeMarking(spec, answer, baseline, ai.value)), modelFollowUp: ai.value.followUp ?? undefined };
  }
  if (spec.source === "objectives") {
    if (ai.limited) return { ok: false, message: `${limitMessage(ai.limited, "teach-back").title}. This lesson needs it to read your explanation, and it comes back tomorrow.` };
    return { ok: false, message: "No model could read your explanation just now. Please try again in a moment." };
  }
  return { ok: true, marking: applyErrors(baseline), ...(ai.limited ? { limited: ai.limited } : {}) };
}
