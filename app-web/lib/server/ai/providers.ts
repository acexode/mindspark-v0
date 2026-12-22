import "server-only";
import { createOpenAI } from "@ai-sdk/openai";
import type { LanguageModelV1 } from "ai";
import { STUDENT_CLOUD_BASE_URL, STUDENT_CLOUD_MODEL } from "@/lib/domain/tutor/cloud-key";

/** "ollama" is the local model, "cloud" is any OpenAI-compatible hosted API, "ai" is OpenAI itself. */
export type ProviderName = "ollama" | "cloud" | "ai";

export interface TutorProvider {
  name: ProviderName;
  /** The model id sent to the provider, kept so a failure note can name it. */
  modelId: string;
  model: LanguageModelV1;
  timeoutMs: number;
  /**
   * Who pays: "operator" is the app's own key (metered and limited, lib/server/ai/usage), "student" a key the student
   * saved, "local" the model on this machine. Absent on test fakes, which are never metered.
   */
  billing?: "operator" | "student" | "local";
}

export const DEFAULT_OLLAMA_MODEL = "llama3.2:3b";
const DEFAULT_ORDER: ProviderName[] = ["ollama", "cloud", "ai"];
const ORDER_NAMES: Record<string, ProviderName> = { ollama: "ollama", local: "ollama", cloud: "cloud", online: "cloud", openai: "ai", ai: "ai" };

/** `TUTOR_PROVIDER_ORDER=cloud,ollama` puts the hosted model first. Unknown names are ignored; unlisted providers are not used. */
export function providerOrder(env: Record<string, string | undefined> = process.env, hasStudentKey = false): ProviderName[] {
  const raw = env.TUTOR_PROVIDER_ORDER?.trim();
  // A student who saved their own key asked for the online model: it goes first unless the operator set an order.
  if (!raw) return hasStudentKey ? ["cloud", "ollama", "ai"] : DEFAULT_ORDER;
  const order = raw
    .split(",")
    .map((part) => ORDER_NAMES[part.trim().toLowerCase()])
    .filter((name): name is ProviderName => Boolean(name));
  return order.length > 0 ? [...new Set(order)] : DEFAULT_ORDER;
}

/**
 * Providers in the order they are tried; a provider that fails or is not configured falls through to
 * the next, and finally to the built-in guidance. Ollama is always attempted when listed: with nothing
 * listening it fails fast, so no flag is needed to run without it.
 *
 * The "cloud" provider is any OpenAI-compatible hosted API (Groq, Google AI Studio, OpenRouter, Cerebras, ...),
 * enabled by setting CLOUD_AI_BASE_URL, CLOUD_AI_API_KEY and CLOUD_AI_MODEL together.
 */
/**
 * Which OpenAI model a call gets on the operator's key. Tutor replies are what students read, so they get the stronger
 * model (`OPENAI_TUTOR_MODEL`, default gpt-4o: in a side-by-side test gpt-4o-mini contradicted the lesson it was given).
 * Everything else (suggestions, the scope check, marking, the study lab, drafting) is the helper model
 * (`OPENAI_HELPER_MODEL`, default gpt-4o-mini), where the cheaper model does well. Judging a student's drawing needs a
 * model that can follow lines (`OPENAI_DRAWING_MODEL`): asked about 16 drawings with known mistakes, gpt-4o and
 * gpt-4o-mini called right circuits wrong and wrong ones right, while the default below got all 16 every time.
 */
export type ModelTier = "reply" | "helper" | "drawing";

export const DEFAULT_REPLY_MODEL = "gpt-4o";
export const DEFAULT_HELPER_MODEL = "gpt-4o-mini";
export const DEFAULT_DRAWING_MODEL = "gpt-5.6-luna";

export function openaiModelFor(tier: ModelTier, env: Record<string, string | undefined> = process.env): string {
  if (tier === "drawing") return env.OPENAI_DRAWING_MODEL ?? DEFAULT_DRAWING_MODEL;
  return tier === "reply" ? (env.OPENAI_TUTOR_MODEL ?? DEFAULT_REPLY_MODEL) : (env.OPENAI_HELPER_MODEL ?? DEFAULT_HELPER_MODEL);
}

export function tutorProviders(
  env: Record<string, string | undefined> = process.env,
  studentCloudKey?: string,
  studentCloudModel?: string,
  tier: ModelTier = "helper",
): TutorProvider[] {
  const baseUrl = (env.OLLAMA_BASE_URL ?? "http://localhost:11434").replace(/\/+$/, "");
  const available: Partial<Record<ProviderName, TutorProvider>> = {
    ollama: {
      name: "ollama",
      modelId: env.OLLAMA_MODEL ?? DEFAULT_OLLAMA_MODEL,
      // Ollama ignores the key; the SDK just requires one.
      model: createOpenAI({ baseURL: `${baseUrl}/v1`, apiKey: "ollama" })(env.OLLAMA_MODEL ?? DEFAULT_OLLAMA_MODEL),
      timeoutMs: Number(env.OLLAMA_TIMEOUT_MS) || 60_000,
      billing: "local",
    },
  };

  // The student's own key (saved on their profile) wins over the machine-wide one, so each student's usage is theirs.
  const cloudKey = studentCloudKey ?? env.CLOUD_AI_API_KEY;
  const cloudBase = studentCloudKey ? (env.CLOUD_AI_BASE_URL ?? STUDENT_CLOUD_BASE_URL) : env.CLOUD_AI_BASE_URL;
  const cloudModel = studentCloudKey ? (studentCloudModel ?? env.CLOUD_AI_MODEL ?? STUDENT_CLOUD_MODEL) : env.CLOUD_AI_MODEL;
  if (cloudKey && cloudBase && cloudModel) {
    available.cloud = {
      name: "cloud",
      modelId: cloudModel,
      model: createOpenAI({ baseURL: cloudBase.replace(/\/+$/, ""), apiKey: cloudKey })(cloudModel),
      timeoutMs: Number(env.CLOUD_AI_TIMEOUT_MS) || 25_000,
      billing: studentCloudKey ? "student" : "operator",
    };
  }

  if (env.OPENAI_API_KEY) {
    const openaiModel = openaiModelFor(tier, env);
    available.ai = {
      name: "ai",
      modelId: openaiModel,
      // "strict" asks OpenAI to report token usage on streamed replies too, which the usage meter needs.
      model: createOpenAI({ apiKey: env.OPENAI_API_KEY, compatibility: "strict" })(openaiModel, tier === "drawing" ? { reasoningEffort: "low" } : {}),
      timeoutMs: 30_000,
      billing: "operator",
    };
  }

  return providerOrder(env, Boolean(studentCloudKey))
    .map((name) => available[name])
    .filter((provider): provider is TutorProvider => Boolean(provider));
}
