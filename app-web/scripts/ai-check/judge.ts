import { generateText } from "ai";
import { extractJson } from "@/lib/domain/ai/structured";
import { tutorProviders } from "@/lib/server/ai/providers";

/**
 * A stronger model that reads what a feature wrote. It only points at things for a person to look at: every flag it
 * raises was read before it counted for or against a feature.
 */
export const JUDGE_MODEL = "gpt-5.6-terra";

async function ask(system: string, prompt: string): Promise<unknown> {
  const judge = tutorProviders({ OPENAI_API_KEY: process.env.OPENAI_API_KEY, OPENAI_HELPER_MODEL: JUDGE_MODEL }).find((p) => p.name === "ai")!;
  const { text } = await generateText({ model: judge.model, system, prompt, maxTokens: 2_500, maxRetries: 1, abortSignal: AbortSignal.timeout(120_000) });
  const json = extractJson(text);
  return json.ok ? json.value : null;
}

/** Answers each question from the text alone, without seeing the key: the options that are right, by position. */
export async function answerBlind(text: string, questions: ReadonlyArray<{ stem: string; options: string[] }>): Promise<number[][]> {
  const list = questions.map((q, i) => `${i + 1}. ${q.stem}\n${q.options.map((o, n) => `   [${n}] ${o}`).join("\n")}`).join("\n\n");
  const reply = await ask(
    'Answer each multiple-choice question from the passage and sound general knowledge. Work every calculation out. List every option that is correct: usually one, but list two if two are truly correct, and none if none is. Reply with JSON only: {"answers":[{"q":1,"right":[2]}]}.',
    `Passage:\n${text}\n\nQuestions:\n${list}`,
  );
  const answers = (reply as { answers?: Array<{ q: number; right: number[] }> } | null)?.answers ?? [];
  return questions.map((_, i) => answers.find((a) => a.q === i + 1)?.right ?? []);
}

/** Statements in a text that are false, each quoted with why. */
export async function falseStatements(text: string, source?: string): Promise<Array<{ quote: string; why: string }>> {
  const reply = await ask(
    "You check study material for a student. List only statements that are factually wrong, calculations that are wrong, or statements that contradict the source when one is given. Check every number and every formula. Simplifications that do not mislead are fine; do not list style, missing detail or things you would merely word differently. " +
      'Reply with JSON only: {"wrong":[{"quote":"exact words","why":"short reason"}]}, or {"wrong":[]}.',
    `${source ? `Source:\n${source}\n\n` : ""}Material to check:\n${text}`,
  );
  return (reply as { wrong?: Array<{ quote: string; why: string }> } | null)?.wrong ?? [];
}
