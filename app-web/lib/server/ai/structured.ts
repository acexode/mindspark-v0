import "server-only";
import { generateText, type CoreMessage } from "ai";
import type { z } from "zod";
import { buildStructuredPrompt, describeIssues, extractJson, retryMessage, type UntrustedBlock } from "@/lib/domain/ai/structured";
import { failureNote } from "@/lib/domain/tutor/provider-errors";
import { getTutorKey } from "@/lib/server/profile/tutor-key-store";
import { resolveCloudModel } from "./cloud-models";
import { asFeature, type AiFeature, type LimitKind } from "@/lib/domain/ai-usage/limits";
import { tutorProviders, type ModelTier, type ProviderName, type TutorProvider } from "./providers";
import { meter, type Metered } from "./usage/meter";

/**
 * "Ask a model, get validated JSON back, fall back cleanly." One helper for every feature that needs a structured
 * answer from a model (Teach Me Back marking, homework extraction, viva questions, exam-coach wording...).
 *
 * Providers are tried in the tutor's order. A reply that is not valid JSON, or does not match the schema, gets one
 * retry on the same provider with the problem described; after that the next provider is asked. A provider that
 * fails to answer at all is skipped for the rest of the run. Every caller must have a deterministic fallback for
 * `ok: false`. Failures are logged as one line each, never with the prompt or the reply.
 */
export interface StructuredTask<T> {
  /** A short name for the logs, e.g. "teachback-mark". */
  task: string;
  schema: z.ZodType<T, z.ZodTypeDef, unknown>;
  /** The instructions, including the JSON shape wanted. A JSON-only rule is added. */
  system: string;
  prompt: string;
  /** Student-written or uploaded text: fenced after the prompt and described to the model as data. */
  data?: readonly UntrustedBlock[];
  /** "local-first" (default) is the tutor's own order; "online-first" puts every online model ahead of the local one. */
  order?: "local-first" | "online-first";
  /** Images need an online model: the local one is left out. */
  needsVision?: boolean;
  /** Images sent with the prompt (a photo of homework). Setting any implies `needsVision`. Never logged or stored. */
  images?: ReadonlyArray<{ data: Uint8Array; mimeType: string }>;
  /** Which of the operator's models to ask; the helper model unless the task needs another. */
  tier?: ModelTier;
  /** Per attempt; defaults to each provider's own timeout. */
  timeoutMs?: number;
  maxTokens?: number;
  temperature?: number;
  /** Already resolved providers (tests, or a caller that has them). Defaults to the current student's. */
  providers?: readonly TutorProvider[];
  /** Shared across several tasks in one run, so a provider that failed in one is not asked again in the next. */
  failed?: Set<ProviderName>;
  signal?: AbortSignal;
}

/** `limited` is set when the operator's online model was left out because today's allowance or ceiling was used up. */
export type StructuredResult<T> = { ok: true; value: T; source: ProviderName } | { ok: false; reason: string; limited?: LimitKind };

const NO_MODEL = "No model is available. Start Ollama on this laptop, or save an online key in your profile.";
const NO_VISION = "This needs an online model. Save an online key in your profile to use it.";
const ALL_FAILED = "No model could finish this just now. Please try again in a moment.";
const LIMITED = "Today's online model time is used up. It comes back tomorrow.";

/** The current student's providers, as the tutor resolves them, through the usage meter (the task name is the feature). */
async function studentProviders(feature: AiFeature, tier?: ModelTier): Promise<Metered> {
  const key = (await getTutorKey()) ?? undefined;
  const model = key ? await resolveCloudModel(key) : undefined;
  return meter(feature, tutorProviders(process.env, key, model, tier));
}

export function orderProviders(all: readonly TutorProvider[], order: StructuredTask<unknown>["order"], needsVision = false): TutorProvider[] {
  const online = all.filter((p) => p.name !== "ollama");
  if (needsVision) return online;
  return order === "online-first" ? [...online, ...all.filter((p) => p.name === "ollama")] : [...all];
}

type Attempt<T> = { kind: "value"; value: T } | { kind: "invalid"; problem: string; reply: string };

function check<T>(schema: StructuredTask<T>["schema"], reply: string): Attempt<T> {
  const json = extractJson(reply);
  if (!json.ok) return { kind: "invalid", problem: json.error, reply };
  const parsed = schema.safeParse(json.value);
  if (!parsed.success) return { kind: "invalid", problem: `It did not match the shape asked for:\n${describeIssues(parsed.error)}`, reply };
  return { kind: "value", value: parsed.data };
}

export async function runStructuredTask<T>(spec: StructuredTask<T>): Promise<StructuredResult<T>> {
  const { providers: all, limited } = spec.providers ? { providers: [...spec.providers], limited: null } : await studentProviders(asFeature(spec.task), spec.tier);
  const failed = spec.failed ?? new Set<ProviderName>();
  const vision = Boolean(spec.needsVision || spec.images?.length);
  const candidates = orderProviders(all, spec.order, vision).filter((p) => !failed.has(p.name));
  if (candidates.length === 0) {
    if (limited) return { ok: false, reason: LIMITED, limited };
    return { ok: false, reason: vision ? NO_VISION : NO_MODEL };
  }

  const { system, prompt } = buildStructuredPrompt(spec.system, spec.prompt, spec.data);
  const log = (text: string) => console.warn(`[structured:${spec.task}] ${text}`);

  for (const provider of candidates) {
    const content = spec.images?.length
      ? [{ type: "text" as const, text: prompt }, ...spec.images.map((image) => ({ type: "image" as const, image: image.data, mimeType: image.mimeType }))]
      : prompt;
    const messages: CoreMessage[] = [{ role: "user", content }];
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        if (spec.signal?.aborted) return { ok: false, reason: "Stopped." };
        const timeout = AbortSignal.timeout(spec.timeoutMs ?? provider.timeoutMs);
        const { text } = await generateText({
          model: provider.model,
          system,
          messages,
          maxTokens: spec.maxTokens ?? 1200,
          temperature: spec.temperature ?? 0.2,
          maxRetries: 0,
          abortSignal: spec.signal ? AbortSignal.any([timeout, spec.signal]) : timeout,
        });
        const result = check(spec.schema, text);
        if (result.kind === "value") return { ok: true, value: result.value, source: provider.name };
        log(`${provider.name} reply ${attempt === 0 ? "was unusable; retrying once" : "was unusable again; moving on"}.`);
        messages.push({ role: "assistant", content: result.reply }, { role: "user", content: retryMessage(result.problem) });
      }
      // It answered, just not usefully: the next provider may do better, but this one is not marked failed for the run.
    } catch (error) {
      if (spec.signal?.aborted) return { ok: false, reason: "Stopped." };
      failed.add(provider.name);
      log(failureNote(provider.name, error, provider.modelId));
    }
  }
  return limited ? { ok: false, reason: LIMITED, limited } : { ok: false, reason: ALL_FAILED };
}
