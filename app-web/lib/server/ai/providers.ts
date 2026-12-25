import "server-only";
import { createOpenAI } from "@ai-sdk/openai";
import { wrapLanguageModel, type LanguageModelV1 } from "ai";
import { STUDENT_CLOUD_BASE_URL, STUDENT_CLOUD_MODEL } from "@/lib/domain/tutor/cloud-key";
import { runMode } from "@/lib/server/mode";
import { isDown, openaiDown } from "./reach";

/** When there is nothing to ask. On a school's server a student can start no model and has no "this laptop". */
export const noModelWords = (): string =>
  runMode() === "hub"
    ? "The AI helper isn't available on the school's server just now. Your lessons, practice and tests all work without it."
    : "No model is available. Start Ollama on this laptop, or save an online key in your profile.";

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
  if (!raw) {
    // A whole school asking one computer's own model would wait minutes: there it is the last resort.
    if (runMode() === "hub") return ["cloud", "ai", "ollama"];
    return hasStudentKey ? ["cloud", "ollama", "ai"] : DEFAULT_ORDER;
  }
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
 * Which OpenAI model a call gets on the operator's key, by what the call has to get right:
 * - "reply": the tutor's own words to a student (`OPENAI_TUTOR_MODEL`, default gpt-4o).
 * - "careful": anything with a right answer (working out, marking, reading a photo, judging a drawing), and anything a
 *   student keeps and learns from (`OPENAI_CAREFUL_MODEL`, default gpt-5.6-luna; `OPENAI_DRAWING_MODEL`, its first name,
 *   still works). Tried on cases with known answers, gpt-4o-mini got a third of homework answers wrong and this one none:
 *   see reports/AI answers check.html, and `npm run ai:check` to try it again.
 * - "helper": small jobs where wording is enough (follow-up chips, the scope check, drafting) (`OPENAI_HELPER_MODEL`,
 *   default gpt-4o-mini).
 */
export type ModelTier = "reply" | "helper" | "careful";

export const DEFAULT_REPLY_MODEL = "gpt-4o";
export const DEFAULT_HELPER_MODEL = "gpt-4o-mini";
export const DEFAULT_CAREFUL_MODEL = "gpt-5.6-luna";

export function openaiModelFor(tier: ModelTier, env: Record<string, string | undefined> = process.env): string {
  if (tier === "careful") return env.OPENAI_CAREFUL_MODEL ?? env.OPENAI_DRAWING_MODEL ?? DEFAULT_CAREFUL_MODEL;
  return tier === "reply" ? (env.OPENAI_TUTOR_MODEL ?? DEFAULT_REPLY_MODEL) : (env.OPENAI_HELPER_MODEL ?? DEFAULT_HELPER_MODEL);
}

/** Models that think before they answer. Their thinking counts towards the reply's token limit. */
export const isReasoningModel = (modelId: string) => /^(?:o\d|gpt-5)/.test(modelId);

/** Tokens allowed for thinking, on top of what a caller allows for its reply, so a small limit never cuts the reply off. */
export const REASONING_ROOM = 3_000;

/** The operator's OpenAI model; one that reasons is asked for brief thinking and given room for it, whatever the feature. */
function openaiModel(modelId: string, apiKey: string): LanguageModelV1 {
  const reasons = isReasoningModel(modelId);
  // "strict" asks OpenAI to report token usage on streamed replies too, which the usage meter needs.
  const model = createOpenAI({ apiKey, compatibility: "strict" })(modelId, reasons ? { reasoningEffort: "low" } : {});
  if (!reasons) return model;
  return wrapLanguageModel({
    model,
    middleware: { transformParams: async ({ params }) => (params.maxTokens ? { ...params, maxTokens: params.maxTokens + REASONING_ROOM } : params) },
  });
}

export function tutorProviders(
  env: Record<string, string | undefined> = process.env,
  studentCloudKey?: string,
  studentCloudModel?: string,
  tier: ModelTier = "helper",
): TutorProvider[] {
  const baseUrl = (env.OLLAMA_BASE_URL ?? "http://localhost:11434").replace(/\/+$/, "");
  const available: Partial<Record<ProviderName, TutorProvider>> = {};
  // On a school server or a laptop, whatever is known not to answer is left out, so nobody waits for it (reach.ts).
  if (!isDown(baseUrl)) {
    available.ollama = {
      name: "ollama",
      modelId: env.OLLAMA_MODEL ?? DEFAULT_OLLAMA_MODEL,
      // Ollama ignores the key; the SDK just requires one.
      model: createOpenAI({ baseURL: `${baseUrl}/v1`, apiKey: "ollama" })(env.OLLAMA_MODEL ?? DEFAULT_OLLAMA_MODEL),
      timeoutMs: Number(env.OLLAMA_TIMEOUT_MS) || 60_000,
      billing: "local",
    };
  }

  // The student's own key (saved on their profile) wins over the machine-wide one, so each student's usage is theirs.
  const cloudKey = studentCloudKey ?? env.CLOUD_AI_API_KEY;
  const cloudBase = studentCloudKey ? (env.CLOUD_AI_BASE_URL ?? STUDENT_CLOUD_BASE_URL) : env.CLOUD_AI_BASE_URL;
  const cloudModel = studentCloudKey ? (studentCloudModel ?? env.CLOUD_AI_MODEL ?? STUDENT_CLOUD_MODEL) : env.CLOUD_AI_MODEL;
  if (cloudKey && cloudBase && cloudModel && !isDown(cloudBase)) {
    available.cloud = {
      name: "cloud",
      modelId: cloudModel,
      model: createOpenAI({ baseURL: cloudBase.replace(/\/+$/, ""), apiKey: cloudKey })(cloudModel),
      timeoutMs: Number(env.CLOUD_AI_TIMEOUT_MS) || 25_000,
      billing: studentCloudKey ? "student" : "operator",
    };
  }

  if (env.OPENAI_API_KEY && !openaiDown()) {
    const modelId = openaiModelFor(tier, env);
    available.ai = {
      name: "ai",
      modelId,
      model: openaiModel(modelId, env.OPENAI_API_KEY),
      timeoutMs: 30_000,
      billing: "operator",
    };
  }

  return providerOrder(env, Boolean(studentCloudKey))
    .map((name) => available[name])
    .filter((provider): provider is TutorProvider => Boolean(provider));
}
