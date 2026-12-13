import "server-only";
import { generateText } from "ai";
import { buildMarkingMessages, parseMarking, type AiMarking } from "@/lib/domain/ssce/ai-marking";
import { getTutorKey } from "@/lib/server/profile/tutor-key-store";
import { resolveCloudModel } from "./cloud-models";
import { tutorProviders, type TutorProvider } from "./providers";

/**
 * Only online models mark theory answers. The small local model cannot judge a written answer reliably,
 * so with no online model configured the student marks their own (and is told why).
 */
async function onlineProviders(): Promise<TutorProvider[]> {
  const key = (await getTutorKey()) ?? undefined;
  const model = key ? await resolveCloudModel(key) : undefined;
  return tutorProviders(process.env, key, model).filter((p) => p.name !== "ollama");
}

export async function aiMarkingAvailable(): Promise<boolean> {
  const key = await getTutorKey();
  return Boolean(key) || tutorProviders(process.env).some((p) => p.name !== "ollama");
}

export async function markTheoryAnswer(input: { subject: string; stem: string; guide: readonly string[]; answer: string }): Promise<AiMarking | null> {
  for (const provider of await onlineProviders()) {
    try {
      const { text } = await generateText({
        model: provider.model,
        messages: buildMarkingMessages(input),
        temperature: 0,
        maxTokens: 900,
        abortSignal: AbortSignal.timeout(provider.timeoutMs),
      });
      const marking = parseMarking(text, input.guide.length);
      if (marking) return marking;
    } catch (error) {
      console.warn(`[theory-marking] ${provider.name} failed: ${(error as Error).name}`);
    }
  }
  return null;
}
