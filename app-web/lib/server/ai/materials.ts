import "server-only";
import { generateText, streamText } from "ai";
import { MAX_QUESTIONS } from "@/lib/domain/materials/limits";
import { explainPrompt, questionPrompt, type SectionInfo } from "@/lib/domain/materials/prompts";
import { parseQuestionBatch, toPublicMaterialQuestion, type MaterialQuestion, type PublicMaterialQuestion } from "@/lib/domain/materials/questions";
import { planSections } from "@/lib/domain/materials/sections";
import { failureNote } from "@/lib/domain/tutor/provider-errors";
import type { ProviderName, TutorProvider } from "./providers";

export type MaterialTask = "explain" | "questions" | "both";

/** What the browser is told as work proceeds. One JSON object per line. */
export type MaterialEvent =
  | { type: "start"; sections: number; truncated: boolean; usedChars: number; totalChars: number }
  | { type: "part"; index: number; total: number }
  | { type: "text"; text: string }
  | { type: "questions"; items: PublicMaterialQuestion[]; dropped: number }
  | { type: "note"; text: string }
  | { type: "done"; source: ProviderName | null }
  | { type: "error"; message: string };

export interface MaterialResult {
  explanation?: string;
  questions?: MaterialQuestion[];
}

interface RunArgs {
  title: string;
  text: string;
  task: MaterialTask;
  providers: TutorProvider[];
  emit: (event: MaterialEvent) => void;
  signal?: AbortSignal;
}

const EXPLAIN_TOKENS = 600;
const QUESTION_TOKENS = 1000;
/** Longest silence mid-explanation before it is declared stalled; generous, because a CPU-only laptop pauses. */
const IDLE_MS = 30_000;
const QUESTION_MIN_TIMEOUT_MS = 120_000;
const TEMPERATURE = 0.3;

const any = (signals: (AbortSignal | undefined)[]) => AbortSignal.any(signals.filter((s): s is AbortSignal => Boolean(s)));

/** A provider that failed once in this run is not asked again, so a dead connection costs one wait, not one per section. */
class Providers {
  private failed = new Set<ProviderName>();
  constructor(
    private readonly all: TutorProvider[],
    private readonly emit: RunArgs["emit"],
  ) {}

  live(): TutorProvider[] {
    return this.all.filter((p) => !this.failed.has(p.name));
  }

  fail(provider: TutorProvider, error: unknown): void {
    this.failed.add(provider.name);
    const text = failureNote(provider.name, error, provider.modelId);
    console.warn(`[study-lab] ${text}`);
    this.emit({ type: "note", text });
  }
}

/** Streams one section's explanation. Returns who answered, or null if nobody did. */
async function streamExplanation(providers: Providers, prompt: { system: string; prompt: string }, signal: AbortSignal | undefined, onText: (text: string) => void): Promise<ProviderName | null> {
  for (const provider of providers.live()) {
    const controller = new AbortController();
    const firstTokenTimer = setTimeout(() => controller.abort(), provider.timeoutMs);
    try {
      const result = streamText({
        model: provider.model,
        ...prompt,
        maxTokens: EXPLAIN_TOKENS,
        temperature: TEMPERATURE,
        maxRetries: 0,
        abortSignal: any([controller.signal, signal]),
      });
      const chunks = result.textStream[Symbol.asyncIterator]();
      const first = await chunks.next();
      clearTimeout(firstTokenTimer);
      if (first.done || !first.value) throw new Error("empty reply");
      onText(first.value);

      for (;;) {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const stalled = new Promise<"stalled">((resolve) => {
          timer = setTimeout(() => resolve("stalled"), IDLE_MS);
        });
        const next = await Promise.race([chunks.next(), stalled]).finally(() => clearTimeout(timer));
        if (next === "stalled") {
          controller.abort();
          onText("\n\n[The explanation stopped early.]");
          return provider.name;
        }
        if (next.done) return provider.name;
        onText(next.value);
      }
    } catch (error) {
      clearTimeout(firstTokenTimer);
      controller.abort();
      if (signal?.aborted) return null;
      providers.fail(provider, error);
    }
  }
  return null;
}

async function questionsForSection(
  providers: Providers,
  prompt: { system: string; prompt: string },
  section: string,
  signal: AbortSignal | undefined,
): Promise<{ questions: MaterialQuestion[]; dropped: number; source: ProviderName | null }> {
  let dropped = 0;
  for (const provider of providers.live()) {
    try {
      const { text } = await generateText({
        model: provider.model,
        ...prompt,
        maxTokens: QUESTION_TOKENS,
        temperature: TEMPERATURE,
        maxRetries: 0,
        abortSignal: any([AbortSignal.timeout(Math.max(provider.timeoutMs, QUESTION_MIN_TIMEOUT_MS)), signal]),
      });
      const batch = parseQuestionBatch(text, section);
      dropped += batch.dropped;
      if (batch.questions.length > 0) return { questions: batch.questions, dropped, source: provider.name };
      // The model answered but nothing usable came out; the next provider may do better, so this one is not marked failed.
    } catch (error) {
      if (signal?.aborted) return { questions: [], dropped, source: null };
      providers.fail(provider, error);
    }
  }
  return { questions: [], dropped, source: null };
}

/**
 * Explains and/or writes questions for a student's material, a section at a time, reporting progress through `emit`.
 * Returns what to save. Nothing here talks to the browser or the disk.
 */
export async function runMaterialTask({ title, text, task, providers: all, emit, signal }: RunArgs): Promise<MaterialResult> {
  const plan = planSections(text);
  emit({ type: "start", sections: plan.sections.length, truncated: plan.truncated, usedChars: plan.usedChars, totalChars: plan.totalChars });
  if (all.length === 0) {
    emit({ type: "error", message: "No model is available. Start Ollama on this laptop, or save an online key in your profile." });
    return {};
  }

  const providers = new Providers(all, emit);
  const result: MaterialResult = {};
  let lastSource: ProviderName | null = null;
  const info = (index: number): SectionInfo => ({ title, index: index + 1, total: plan.sections.length });

  if (task !== "questions") {
    let explanation = "";
    for (const [i, section] of plan.sections.entries()) {
      if (signal?.aborted) return result;
      emit({ type: "part", index: i + 1, total: plan.sections.length });
      if (plan.sections.length > 1) explanation += `${i > 0 ? "\n\n" : ""}Part ${i + 1} of ${plan.sections.length}\n`;
      const source = await streamExplanation(providers, explainPrompt(section, info(i)), signal, (chunk) => {
        explanation += chunk;
        emit({ type: "text", text: chunk });
      });
      if (!source) break;
      lastSource = source;
    }
    if (explanation.trim()) result.explanation = explanation.trim();
    else emit({ type: "error", message: "The explanation could not be written. Check that Ollama is running, then try again." });
  }

  if (task !== "explain") {
    const questions: MaterialQuestion[] = [];
    const seen = new Set<string>();
    let dropped = 0;
    for (const [i, section] of plan.sections.entries()) {
      if (signal?.aborted || questions.length >= MAX_QUESTIONS) break;
      const batch = await questionsForSection(providers, questionPrompt(section, info(i)), section, signal);
      dropped += batch.dropped;
      const fresh = batch.questions.filter((q) => !seen.has(q.stem.toLowerCase())).slice(0, MAX_QUESTIONS - questions.length);
      for (const q of fresh) seen.add(q.stem.toLowerCase());
      questions.push(...fresh);
      if (batch.source) lastSource = batch.source;
      if (fresh.length > 0) emit({ type: "questions", items: fresh.map(toPublicMaterialQuestion), dropped: batch.dropped });
    }
    if (questions.length > 0) result.questions = questions;
    else emit({ type: "error", message: `No questions could be written from this text${dropped > 0 ? ` (${dropped} did not match your material and were discarded)` : ""}. Try again, or use a longer passage.` });
  }

  emit({ type: "done", source: lastSource });
  return result;
}
