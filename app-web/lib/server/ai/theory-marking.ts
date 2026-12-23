import "server-only";
import { generateText } from "ai";
import { buildMarkingMessages, parseMarking, type AiMarking } from "@/lib/domain/ssce/ai-marking";
import { getTutorKey } from "@/lib/server/profile/tutor-key-store";
import { resolveCloudModel } from "./cloud-models";
import type { AiFeature, LimitKind } from "@/lib/domain/ai-usage/limits";
import { tutorProviders, type TutorProvider } from "./providers";
import { meter, type Metered } from "./usage/meter";

/**
 * Only online models mark theory answers. The small local model cannot judge a written answer reliably,
 * so with no online model configured the student marks their own (and is told why).
 */
async function onlineProviders(feature: AiFeature): Promise<Metered> {
  const key = (await getTutorKey()) ?? undefined;
  const model = key ? await resolveCloudModel(key) : undefined;
  return meter(feature, tutorProviders(process.env, key, model, "careful").filter((p) => p.name !== "ollama"));
}

export async function aiMarkingAvailable(): Promise<boolean> {
  const key = await getTutorKey();
  return Boolean(key) || tutorProviders(process.env).some((p) => p.name !== "ollama");
}

/**
 * The marking, or null with `limited` set when today's allowance stopped it (the student then marks their own).
 * Lab conclusions are marked the same way and metered as "lab-marking".
 */
export async function markTheoryAnswer(
  input: { subject: string; stem: string; guide: readonly string[]; answer: string },
  feature: AiFeature = "theory-marking",
  options: { providers?: readonly TutorProvider[] } = {},
): Promise<{ marking: AiMarking | null; limited: LimitKind | null }> {
  const { providers, limited } = options.providers ? { providers: options.providers, limited: null } : await onlineProviders(feature);
  for (const provider of providers) {
    try {
      const { text } = await generateText({
        model: provider.model,
        messages: buildMarkingMessages(input),
        temperature: 0,
        maxTokens: 1_400,
        abortSignal: AbortSignal.timeout(provider.timeoutMs),
      });
      const marking = parseMarking(text, input.guide.length);
      if (marking) return { marking, limited: null };
    } catch (error) {
      console.warn(`[theory-marking] ${provider.name} failed: ${(error as Error).name}`);
    }
  }
  return { marking: null, limited };
}
