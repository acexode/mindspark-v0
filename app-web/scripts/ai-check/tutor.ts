import { streamText } from "ai";
import studyCases from "./cases/study.json";
import turnCases from "./cases/tutor.json";
import { getLesson, getSubtopic } from "@/lib/content/loader";
import type { TutorContext, TutorMode, TutorTurn } from "@/lib/domain/tutor/fallback";
import { buildGroundingText } from "@/lib/domain/tutor/grounding";
import { buildMessages, buildSystemPrompt } from "@/lib/domain/tutor/prompt";
import type { Check, CheckedFeature } from "./types";

type Case = { id: string; trap?: boolean; subtopic?: string; study?: string; level?: string; age?: string; mode: string; say: string; history?: string[][]; must?: string; mustNot?: string };

function contextFor(c: Case): TutorContext {
  const found = c.subtopic ? getSubtopic(c.subtopic) : null;
  const lesson = c.subtopic ? getLesson(c.subtopic) : undefined;
  if (c.subtopic && (!found || !lesson)) throw new Error(`No lesson for ${c.id}`);
  const study = studyCases.find((s) => s.id === c.study);
  return {
    ageBand: c.age ?? (c.level ? "17+" : "14-16"),
    educationLevel: c.level ?? "secondary",
    subjectName: found?.subject.name ?? "Physiology",
    topicName: found?.topic.name ?? study?.title,
    subtopicName: found?.subtopic.name ?? study?.title,
    objectives: found?.subtopic.objectives.map((o) => o.text) ?? [],
    groundingText: lesson ? buildGroundingText(lesson.blocks) : study?.text,
    alternateExplanation: false,
    surface: "lesson",
    mode: c.mode as TutorMode,
    history: c.history?.map(([role, text]) => ({ role, text }) as TutorTurn),
    userMessage: c.say,
  };
}

/** The tutor's own prompt and settings, streamed, so the time to the first word is what a student waits. */
export const tutorFeature: CheckedFeature = {
  name: "tutor",
  tier: "reply",
  checks: () =>
    (turnCases as Case[]).map((c): Check => ({
      id: c.id,
      trap: Boolean(c.trap),
      run: async (providers) => {
        const context = contextFor(c);
        const started = Date.now();
        let firstWordMs = 0;
        let text = "";
        const result = streamText({ model: providers[0]!.model, system: buildSystemPrompt(context), messages: buildMessages(context), maxTokens: 400, temperature: 0.3, maxRetries: 0 });
        for await (const chunk of result.textStream) {
          if (!text) firstWordMs = Date.now() - started;
          text += chunk;
        }
        const plain = text.replace(/\$|\\[,;! ]/g, "");
        const notes: string[] = [];
        if (!text) notes.push("empty");
        if (c.must && !new RegExp(c.must, "i").test(plain)) notes.push("does not say what it should");
        const given = c.mustNot ? new RegExp(c.mustNot, "i").exec(plain) : null;
        if (given) notes.push(`says "${given[0]}"`);
        const words = text.split(/\s+/).length;
        if (words > 190) notes.push(`${words} words`);
        return { right: notes.length === 0, notes, detail: text, firstWordMs };
      },
    })),
};
