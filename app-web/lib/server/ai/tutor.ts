import "server-only";
import { generateText, streamText } from "ai";
import { getDeterministicTutorResponse, PROMPT_VERSION, type TutorContext } from "@/lib/domain/tutor/fallback";
import { skillFallback, type SkillOfflineState } from "@/lib/domain/skills/dialogue";
import { buildMessages, buildSystemPrompt } from "@/lib/domain/tutor/prompt";
import { guardedStream } from "@/lib/domain/tutor/guarded-stream";
import { checkScope, offTopicReply, usesLessonVocabulary } from "@/lib/domain/tutor/scope";
import { failureNote } from "@/lib/domain/tutor/provider-errors";
import type { LimitKind } from "@/lib/domain/ai-usage/limits";
import { tutorProviders, type ProviderName, type TutorProvider } from "./providers";
import { isStudyMessage } from "./scope-check";
import { isSuggestedQuestion } from "./suggestions";
import { meter } from "./usage/meter";
import { readSharedReply, saveSharedReply, sharedReplyKey } from "./usage/reply-cache";
import { levelOf, sharedReplyTee } from "./tutor-shared";

export type { TutorContext };

export interface TutorReply {
  response: string;
  strategy: string;
  promptVersion: string;
  /** "scope" is a deliberate redirect, not a failure: the UI must not call it offline guidance. */
  source: ProviderName | "fallback" | "scope";
  /** Why a provider ahead of the one that answered was skipped, in words a student can read. */
  note?: string;
  /** Set when a dialogue skill fell back: "plan" (Socrates offline) or "needs-model". */
  skillState?: SkillOfflineState;
  /** Set when the reply fell back because today's allowance (or the app's daily ceiling) was used up. */
  limited?: LimitKind;
}

export interface TutorStream {
  source: TutorReply["source"];
  promptVersion: string;
  note?: string;
  skillState?: SkillOfflineState;
  limited?: LimitKind;
  stream: ReadableStream<Uint8Array>;
}

const MAX_TOKENS = 400;
/**
 * Longest the model may stay silent mid-reply. Generous, because a CPU-only machine can pause between
 * tokens, yet far shorter than a whole reply: the old single 60s deadline cut slow answers off silently.
 */
const STREAM_IDLE_MS = 30_000;
/** Absolute cap on one streamed reply, so a model that keeps trickling output cannot hold a request open forever. */
const STREAM_CEILING_MS = 5 * 60_000;
/** Low enough to keep small models from drifting on arithmetic, high enough to avoid canned wording. */
const TEMPERATURE = 0.3;

/** The tutor's version, plus the dialogue skill's when one shaped the prompt: "tutor-v3.1.0+socrates-v1". */
function promptVersionFor(context: TutorContext): string {
  return context.skill ? `${PROMPT_VERSION}+${context.skill.promptVersion}` : PROMPT_VERSION;
}

function fallbackReply(context: TutorContext): TutorReply {
  const skill = skillFallback(context);
  if (skill) return { response: skill.response, strategy: `skill-${skill.state}`, promptVersion: promptVersionFor(context), source: "fallback", skillState: skill.state };
  return { ...getDeterministicTutorResponse(context), promptVersion: promptVersionFor(context), source: "fallback" };
}

function scopeReply(context: TutorContext): TutorReply {
  return { response: offTopicReply(context), strategy: "scope-redirect", promptVersion: promptVersionFor(context), source: "scope" };
}

/** Free pattern check first, then a short model check; off-topic messages never reach the tutor prompt. */
async function withinScope(context: TutorContext): Promise<boolean> {
  if (!checkScope(context.userMessage).allowed) return false;
  // One of the app's own quick-question chips, unchanged: on topic by construction.
  if (context.sharedReply) return true;
  // A question this server wrote from the lesson itself is on topic by construction.
  if (isSuggestedQuestion(context, context.userMessage)) return true;
  // A message that talks about this unit in its own words does not need the extra (slow) model check.
  if (usesLessonVocabulary(context.userMessage, context)) return true;
  return isStudyMessage(context);
}

/** Server log line for an operator; the reason is short and carries no key, prompt or response body. */
function logSkipped(provider: ProviderName, error: unknown, modelId?: string): string {
  const note = failureNote(provider, error, modelId);
  console.warn(`[tutor] ${note}`);
  return note;
}

/**
 * What the student is told about skipped models when a later one answered. An online model that failed is worth a
 * line (the answer may be simpler); the laptop model being unreachable is not, once another model has answered.
 */
function answeredNote(notes: ReadonlyArray<{ provider: ProviderName; text: string }>): string | undefined {
  return notes.filter((n) => n.provider !== "ollama").map((n) => n.text).join(" ") || undefined;
}

function allNotes(notes: ReadonlyArray<{ provider: ProviderName; text: string }>): string | undefined {
  return notes.map((n) => n.text).join(" ") || undefined;
}

function singleChunkStream(text: string): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(text));
      controller.close();
    },
  });
}

/** The tutor's providers through the usage meter: operator-paid ones are recorded, and left out once a limit is met. */
function tutorChain(context: TutorContext): Promise<{ providers: TutorProvider[]; limited: LimitKind | null }> {
  return meter("tutor", tutorProviders(process.env, context.studentCloudKey, context.studentCloudModel, "reply"), { level: levelOf(context) });
}

/** The cache key for a turn whose prompt holds nothing about this student; null for every other turn. */
function sharedKey(context: TutorContext): string | null {
  return context.sharedReply ? sharedReplyKey("tutor", { system: buildSystemPrompt(context), messages: buildMessages(context) }) : null;
}

/** What a student gets when no model answered: the deterministic reply, plus why (a limit is said instead of failure notes). */
function noModelReply(context: TutorContext, limited: LimitKind | null, notes: ReadonlyArray<{ provider: ProviderName; text: string }>): TutorReply {
  return limited ? { ...fallbackReply(context), limited } : { ...fallbackReply(context), note: allNotes(notes) };
}

export async function generateTutorTurn(context: TutorContext): Promise<TutorReply> {
  if (!(await withinScope(context))) return scopeReply(context);
  const key = sharedKey(context);
  const hit = key ? await readSharedReply(key) : null;
  if (hit) return { response: hit.reply, strategy: "shared", promptVersion: promptVersionFor(context), source: hit.source as ProviderName };

  const notes: Array<{ provider: ProviderName; text: string }> = [];
  const { providers, limited } = await tutorChain(context);
  for (const provider of providers) {
    try {
      const { text } = await generateText({
        model: provider.model,
        system: buildSystemPrompt(context),
        messages: buildMessages(context),
        maxTokens: MAX_TOKENS,
        temperature: TEMPERATURE,
        maxRetries: 0,
        abortSignal: AbortSignal.timeout(provider.timeoutMs),
      });

      const response = text.trim();
      if (response) {
        const strategy = context.alternateExplanation ? "alternate-representation" : "socratic";
        if (key && provider.name !== "ollama") saveSharedReply({ key, feature: "tutor", promptVersion: promptVersionFor(context), source: provider.name, reply: response });
        return { response, strategy, promptVersion: promptVersionFor(context), source: provider.name, note: answeredNote(notes) };
      }
      notes.push({ provider: provider.name, text: logSkipped(provider.name, new Error("empty reply"), provider.modelId) });
    } catch (error) {
      // Unreachable, model not pulled, or timed out — try the next provider.
      notes.push({ provider: provider.name, text: logSkipped(provider.name, error, provider.modelId) });
    }
  }

  return noModelReply(context, limited, notes);
}

/**
 * Same provider order as generateTutorTurn, but the reply is streamed as it is
 * written. A provider only wins once its first chunk arrives, so a dead or
 * missing model still falls through to the next provider before any bytes are sent.
 */
export async function streamTutorTurn(context: TutorContext): Promise<TutorStream> {
  const redirect = (): TutorStream => {
    const { response, promptVersion, source } = scopeReply(context);
    return { source, promptVersion, stream: singleChunkStream(response) };
  };

  if (!(await withinScope(context))) return redirect();
  const key = sharedKey(context);
  const hit = key ? await readSharedReply(key) : null;
  if (hit) return { source: hit.source as ProviderName, promptVersion: promptVersionFor(context), stream: singleChunkStream(hit.reply) };

  const notes: Array<{ provider: ProviderName; text: string }> = [];
  const { providers, limited } = await tutorChain(context);
  for (const provider of providers) {
    // The SDK reports API errors (bad key, rate limit) through onError and then just ends the stream; keep the cause.
    let streamError: unknown;
    // `timeoutMs` now bounds the wait for the FIRST token (a cold model load plus reading the prompt),
    // not the whole reply. Once words are flowing, silence between chunks is what is watched.
    const controller = new AbortController();
    const firstTokenTimer = setTimeout(() => controller.abort(), provider.timeoutMs);
    let ceilingTimer: ReturnType<typeof setTimeout> | undefined;

    try {
      const result = streamText({
        model: provider.model,
        system: buildSystemPrompt(context),
        messages: buildMessages(context),
        maxTokens: MAX_TOKENS,
        temperature: TEMPERATURE,
        maxRetries: 0,
        abortSignal: controller.signal,
        onError: (event) => {
          streamError = (event as { error?: unknown }).error ?? event;
        },
      });

      const chunks = result.textStream[Symbol.asyncIterator]();
      const first = await chunks.next();
      clearTimeout(firstTokenTimer);
      if (first.done || !first.value) {
        controller.abort();
        notes.push({ provider: provider.name, text: logSkipped(provider.name, streamError ?? new Error("empty reply"), provider.modelId) });
        continue;
      }

      ceilingTimer = setTimeout(() => controller.abort(), STREAM_CEILING_MS);
      const stream = guardedStream(first.value, chunks, {
        idleMs: STREAM_IDLE_MS,
        finishReason: result.finishReason,
        onStall: () => controller.abort(),
        onEnd: () => clearTimeout(ceilingTimer),
        // Aborting the request ends the metered stream, which then records what was streamed (metered-model.ts).
        onCancel: () => controller.abort(),
      });

      const promptVersion = promptVersionFor(context);
      const shared = key && provider.name !== "ollama" ? sharedReplyTee(stream, (reply) => saveSharedReply({ key, feature: "tutor", promptVersion, source: provider.name, reply })) : stream;
      return { source: provider.name, promptVersion, stream: shared, note: answeredNote(notes) };
    } catch (error) {
      // Unreachable, model not pulled, or no first token in time — fall through to the next provider.
      notes.push({ provider: provider.name, text: logSkipped(provider.name, streamError ?? error, provider.modelId) });
      clearTimeout(firstTokenTimer);
      clearTimeout(ceilingTimer);
      controller.abort();
    }
  }

  const { response, promptVersion, skillState, note } = noModelReply(context, limited, notes);
  return { source: "fallback", promptVersion, skillState, stream: singleChunkStream(response), note, limited: limited ?? undefined };
}
