import "server-only";
import { generateText, streamText } from "ai";
import { MAX_QUESTIONS } from "@/lib/domain/materials/limits";
import { difficultyBrief, questionsPerSection, type TopicSpec } from "@/lib/domain/materials/topic";
import { explainPrompt, questionPrompt, type SectionInfo } from "@/lib/domain/materials/prompts";
import { parseQuestionBatch, toPublicMaterialQuestion, type MaterialQuestion, type PublicMaterialQuestion } from "@/lib/domain/materials/questions";
import { planSections } from "@/lib/domain/materials/sections";
import { writeGuide } from "./topic-guide";
import { failureNote } from "@/lib/domain/tutor/provider-errors";
import type { LimitKind } from "@/lib/domain/ai-usage/limits";
import type { ProviderName, TutorProvider } from "./providers";

/** "topic" writes a study guide from the material's saved topic first, then questions from that guide. */
export type MaterialTask = "explain" | "questions" | "both" | "topic";

/** What the browser is told as work proceeds. One JSON object per line. */
export type MaterialEvent =
  | { type: "start"; sections: number; truncated: boolean; usedChars: number; totalChars: number }
  | { type: "part"; index: number; total: number }
  /** Which part of a topic's study guide is being written. Separate from "part" so it never adds headings to an explanation. */
  | { type: "guide_part"; index: number; total: number }
  | { type: "text"; text: string }
  /** A piece of the study guide being written from a topic. */
  | { type: "guide"; text: string }
  | { type: "questions"; items: PublicMaterialQuestion[]; dropped: number }
  | { type: "note"; text: string }
  /** Good news worth showing whatever happens next, e.g. that a guide was built from course content. */
  | { type: "info"; text: string }
  /** Today's allowance left the online model out; said once, kindly, instead of an error. */
  | { type: "limit"; kind: LimitKind }
  | { type: "done"; source: ProviderName | null }
  | { type: "error"; message: string };

export interface MaterialResult {
  explanation?: string;
  /** The study guide written from a topic. */
  guide?: string;
  questions?: MaterialQuestion[];
}

export interface RunArgs {
  title: string;
  text: string;
  /** Present for a topic material: the settings the guide and its questions follow. */
  topic?: TopicSpec;
  /** Looked-up course content on the same topic, used as the source for the guide. */
  reference?: string;
  task: MaterialTask;
  providers: TutorProvider[];
  emit: (event: MaterialEvent) => void;
  signal?: AbortSignal;
}

export const EXPLAIN_TOKENS = 600;
const QUESTION_TOKENS = 1000;
/** Longest silence mid-explanation before it is declared stalled; generous, because a CPU-only laptop pauses. */
const IDLE_MS = 30_000;
const QUESTION_MIN_TIMEOUT_MS = 120_000;
const TEMPERATURE = 0.3;

const any = (signals: (AbortSignal | undefined)[]) => AbortSignal.any(signals.filter((s): s is AbortSignal => Boolean(s)));

/** A provider that failed once in this run is not asked again, so a dead connection costs one wait, not one per section. */
export class Providers {
  private failed = new Set<ProviderName>();
  constructor(
    private readonly all: TutorProvider[],
    private readonly emit: RunArgs["emit"],
    private readonly label = "study-lab",
  ) {}

  live(): TutorProvider[] {
    return this.all.filter((p) => !this.failed.has(p.name));
  }

  fail(provider: TutorProvider, error: unknown): void {
    this.failed.add(provider.name);
    const text = failureNote(provider.name, error, provider.modelId);
    console.warn(`[${this.label}] ${text}`);
    this.emit({ type: "note", text });
  }
}

/** Streams one section's explanation. Returns who answered, or null if nobody did. */
export async function streamExplanation(
  providers: Providers,
  prompt: { system: string; prompt: string },
  signal: AbortSignal | undefined,
  onText: (text: string) => void,
  maxTokens = EXPLAIN_TOKENS,
): Promise<ProviderName | null> {
  for (const provider of providers.live()) {
    const controller = new AbortController();
    const firstTokenTimer = setTimeout(() => controller.abort(), provider.timeoutMs);
    try {
      const result = streamText({
        model: provider.model,
        ...prompt,
        maxTokens,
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
 * For a topic, it first writes the study guide, then writes the questions from that guide.
 * Returns what to save. Nothing here talks to the browser or the disk.
 */
export async function runMaterialTask({ title, text, topic, reference, task, providers: all, emit, signal }: RunArgs): Promise<MaterialResult> {
  const result: MaterialResult = {};
  if (all.length === 0) {
    emit({ type: "error", message: "No model is available. Start Ollama on this laptop, or save an online key in your profile." });
    return result;
  }

  const providers = new Providers(all, emit);
  let lastSource: ProviderName | null = null;
  let material = text;
  let effective: Exclude<MaterialTask, "topic"> = task === "topic" ? "questions" : task;

  if (task === "topic") {
    if (!topic) {
      emit({ type: "error", message: "This material has no topic to write about." });
      return result;
    }
    const written = await writeGuide({ spec: topic, reference, providers, emit, signal });
    if (!written) return result;
    result.guide = written.guide;
    material = written.guide;
    lastSource = written.source;
    effective = "questions";
  }

  const plan = planSections(material);
  emit({ type: "start", sections: plan.sections.length, truncated: plan.truncated, usedChars: plan.usedChars, totalChars: plan.totalChars });
  const info = (index: number): SectionInfo => ({ title, index: index + 1, total: plan.sections.length });

  if (effective !== "questions") {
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
    else emit({ type: "error", message: "The explanation could not be written. Check that an online key is saved in your profile or that Ollama is running, then try again." });
  }

  if (effective !== "explain") {
    const questions: MaterialQuestion[] = [];
    const seen = new Set<string>();
    let dropped = 0;
    const cap = topic ? topic.questionCount : MAX_QUESTIONS;
    const difficulty = topic ? difficultyBrief(topic.difficulty) : undefined;
    // A short topic guide is one section, which yields at most a handful of questions at a time. A student who asked for
    // more gets further passes over the same text, told not to repeat what is already written; the loop stops when a pass adds nothing.
    const passes = topic ? 3 : 1;
    for (let pass = 0; pass < passes && questions.length < cap && !signal?.aborted; pass++) {
      const before = questions.length;
      for (const [i, section] of plan.sections.entries()) {
        if (signal?.aborted || questions.length >= cap) break;
        const perSection = topic ? (pass === 0 ? questionsPerSection(cap, plan.sections.length) : Math.min(6, cap - questions.length)) : undefined;
        const avoid = pass > 0 ? ` Do not repeat any of these questions: ${questions.map((q) => `"${q.stem}"`).join("; ")}.` : "";
        const extra = difficulty ? `${difficulty}${avoid}` : undefined;
        const batch = await questionsForSection(providers, questionPrompt(section, info(i), perSection, extra), section, signal);
        dropped += batch.dropped;
        const fresh = batch.questions.filter((q) => !seen.has(q.stem.toLowerCase())).slice(0, cap - questions.length);
        for (const q of fresh) seen.add(q.stem.toLowerCase());
        questions.push(...fresh);
        if (batch.source) lastSource = batch.source;
        if (fresh.length > 0) emit({ type: "questions", items: fresh.map(toPublicMaterialQuestion), dropped: batch.dropped });
      }
      if (questions.length === before) break;
    }
    if (questions.length > 0) result.questions = questions;
    else emit({ type: "error", message: `No questions could be written from this text${dropped > 0 ? ` (${dropped} did not match your material and were discarded)` : ""}. Try again, or use a longer passage.` });
  }

  emit({ type: "done", source: lastSource });
  return result;
}
