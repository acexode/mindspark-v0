import "server-only";
import { generateText } from "ai";
import { getSubtopic, getLesson } from "@/lib/content/loader";
import type { LimitKind } from "@/lib/domain/ai-usage/limits";
import { cleanReply, helpMessages, helpSkill, opener } from "@/lib/domain/homework/help";
import { REWRITE_MESSAGE, SOLVE_SYSTEM, answerLeak, answerValues, solutionSchema } from "@/lib/domain/homework/leak";
import type { HelpMode, HelpTurn, HomeworkItem, PrivateAnswer } from "@/lib/domain/homework/types";
import { curriculumOf } from "@/lib/domain/student/curriculum";
import type { StudentProfile } from "@/lib/domain/student/types";
import { lessonText } from "@/lib/domain/teach-back/spec";
import { HELP_TUTOR_MODE } from "@/lib/domain/homework/types";
import { buildSystemPrompt } from "@/lib/domain/tutor/prompt";
import { failureNote } from "@/lib/domain/tutor/provider-errors";
import { resolveCloudModel } from "@/lib/server/ai/cloud-models";
import { tutorProviders, type TutorProvider } from "@/lib/server/ai/providers";
import { runStructuredTask } from "@/lib/server/ai/structured";
import { meter } from "@/lib/server/ai/usage/meter";
import { getTutorKey } from "@/lib/server/profile/tutor-key-store";

/**
 * The model side of homework help. The private answer is worked out once per question (helper model, online first)
 * and kept on the server. Each help reply comes from the tutor's reply model through the usage meter, and is checked
 * against that answer before it is shown: a reply that gives it away gets one rewrite, then the offline help is
 * used instead. The caller decides what the offline help says.
 */
const REPLY_TIMEOUT_MS = 30_000;

export async function solveQuestion(text: string, options: { providers?: readonly TutorProvider[] } = {}): Promise<PrivateAnswer | null> {
  const result = await runStructuredTask({
    task: "homework-solve",
    schema: solutionSchema,
    system: SOLVE_SYSTEM,
    prompt: "Work out the answer to the student's homework question.",
    data: [{ label: "homework", text }],
    order: "online-first",
    // Room for the working that comes before the answer.
    maxTokens: 1_500,
    tier: "careful",
    temperature: 0,
    providers: options.providers,
  });
  if (!result.ok) return null;
  const { finalAnswer, values, option, keyPhrases } = result.value;
  return { finalAnswer: finalAnswer.trim(), values: answerValues(finalAnswer, values), option: option ?? null, keyPhrases: keyPhrases.map((p) => p.trim()).filter(Boolean) };
}

async function replyProviders(): Promise<{ providers: TutorProvider[]; limited: LimitKind | null }> {
  const key = (await getTutorKey()) ?? undefined;
  const model = key ? await resolveCloudModel(key) : undefined;
  return meter("homework-help", tutorProviders(process.env, key, model, "reply"));
}

export interface TutorAsk {
  kind: HelpMode | "review";
  item: Pick<HomeworkItem, "text" | "mapping" | "turns">;
  solution: PrivateAnswer | null;
  profile: Pick<StudentProfile, "ageBand" | "educationLevel" | "classLevel">;
  /** What the student typed now; the mode's own opener when they only pressed the button. */
  message?: string;
  /** Review: the written working. */
  working?: string;
  /** Teach me: the similar example as text (trusted content). */
  example?: string;
}

export type TutorAnswer = { text: string } | { text: null; limited: LimitKind | null; leaked?: boolean };

function contextFor(ask: TutorAsk) {
  const found = ask.item.mapping ? getSubtopic(ask.item.mapping.subtopicId) : null;
  const lesson = found ? getLesson(found.subtopic.id) : null;
  return {
    ageBand: ask.profile.ageBand,
    educationLevel: ask.profile.educationLevel,
    curriculum: curriculumOf(ask.profile),
    subjectName: found?.subject.name ?? "their homework",
    topicName: found?.topic.name,
    subtopicName: found?.subtopic.name,
    objectives: found?.subtopic.objectives.map((o) => o.text) ?? [],
    groundingText: lesson ? lessonText(lesson) : undefined,
    alternateExplanation: false,
    surface: "general" as const,
    mode: HELP_TUTOR_MODE[ask.kind === "review" ? "guide" : ask.kind],
    skill: helpSkill(ask.kind, { example: ask.example, answer: ask.solution }),
  };
}

/** Everything the student has written for this question: their messages, the new one and their working. */
function studentText(ask: TutorAsk): string {
  return [...ask.item.turns.filter((t: HelpTurn) => t.role === "student").map((t) => t.text), ask.message ?? "", ask.working ?? ""].join("\n");
}

export async function askHomeworkTutor(ask: TutorAsk, options: { providers?: readonly TutorProvider[] } = {}): Promise<TutorAnswer> {
  const { providers, limited } = options.providers ? { providers: [...options.providers], limited: null } : await replyProviders();
  if (providers.length === 0) return { text: null, limited };

  const system = buildSystemPrompt(contextFor(ask));
  const latest = ask.message?.trim() || opener(ask.kind);
  const messages = helpMessages(ask.item.text, ask.kind === "review" ? [] : ask.item.turns, latest, ask.working);
  const leakContext = { question: ask.item.text, studentText: studentText(ask), allowedText: ask.example };

  for (const provider of providers) {
    try {
      let conversation = messages;
      let leaked = false;
      for (let attempt = 0; attempt < 2; attempt++) {
        const { text } = await generateText({
          model: provider.model,
          system,
          messages: conversation,
          maxTokens: ask.kind === "teach" ? 450 : 300,
          temperature: 0.3,
          maxRetries: 0,
          abortSignal: AbortSignal.timeout(Math.min(provider.timeoutMs, REPLY_TIMEOUT_MS)),
        });
        const reply = cleanReply(text);
        if (!reply) break;
        const verdict = answerLeak(reply, ask.solution, ask.kind, leakContext);
        if (!verdict.leaks) return { text: reply };
        leaked = true;
        console.warn(`[homework-help] a ${ask.kind} reply gave the answer away (${verdict.why}); ${attempt === 0 ? "asking for a rewrite" : "using the offline help"}.`);
        conversation = [...messages, { role: "assistant", content: reply }, { role: "user", content: REWRITE_MESSAGE }];
      }
      // Two replies that gave it away: never show either. The offline help is honest and safe.
      if (leaked) return { text: null, limited: null, leaked: true };
    } catch (error) {
      console.warn(`[homework-help] ${failureNote(provider.name, error, provider.modelId)}`);
    }
  }
  return { text: null, limited };
}
