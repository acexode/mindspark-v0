import type { HelpMode } from "./types";

/**
 * Help with no model (offline, a spent allowance, or a reply that gave the answer away): built by code from the
 * lesson's own words, so it is always true and never solves anything. Each repeat moves on to the next line.
 */
export interface OfflineTopic {
  name: string;
  objectives: readonly string[];
  /** The lesson's summary points, when it has them. */
  keyIdeas: readonly string[];
}

const GENERIC_HINTS = [
  "Start by writing down what the question gives you and what it asks you to find.",
  "Underline the key words in the question. Which of them is a term you have met in a lesson?",
  "Try a smaller or simpler version of the question first, then use the same steps on yours.",
];

const GUIDE_STEPS = (topic: OfflineTopic | null): string[] => [
  "Let's take it one step at a time. In your own words, what is the question asking you to find?",
  "What does the question give you? List the numbers, facts or terms it mentions.",
  topic
    ? `Which idea from ${topic.name} connects what you have to what you need?${topic.objectives[0] ? ` The lesson's aim may help: ${lowerFirst(topic.objectives[0])}` : ""}`
    : "Which idea or formula connects what you have to what you need?",
  "Write the first step of your working, then tell me what you get.",
  "Now the next step: what follows from the line you just wrote?",
  "When you have an answer, check it: put it back into the question, or ask whether it is a sensible size.",
];

function lowerFirst(text: string): string {
  const t = text.trim().replace(/\.$/, "");
  return `${t[0]?.toLowerCase() ?? ""}${t.slice(1)}.`;
}

export function offlineReply(mode: HelpMode, topic: OfflineTopic | null, turn: number, hasExample: boolean): string {
  if (mode === "teach") {
    if (hasExample) return "Here is a similar example, worked step by step. Follow the method on it, then use the same steps on your own question.";
    return topic
      ? `There is no similar example for ${topic.name} here yet. The lesson explains the idea: read it, then try the first step of your question and ask me to check it.`
      : "Mindspark could not find a similar example for this question. Try Hint me, or Guide me to go one step at a time.";
  }
  if (mode === "guide") {
    const steps = GUIDE_STEPS(topic);
    return steps[Math.min(turn, steps.length - 1)]!;
  }
  const hints = topic
    ? [`This question is about ${topic.name}. ${GENERIC_HINTS[0]}`, ...topic.keyIdeas.map((idea) => `A key idea from the lesson: ${idea}`), ...GENERIC_HINTS.slice(1)]
    : GENERIC_HINTS;
  return hints[turn % hints.length]!;
}
