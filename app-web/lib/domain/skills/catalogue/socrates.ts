import type { SkillDefinition } from "../types";

/**
 * The tutor only asks, affirms and redirects; it never states the answer. Plan §5.5.
 * Small local models follow short, concrete rules, so the rule block is a list of
 * plain orders rather than a persona essay. Bump `promptVersion` with any change.
 */
export const socrates: SkillDefinition = {
  id: "socrates",
  command: "/socrates",
  aliases: ["/askme"],
  name: "Ask me, don't tell me",
  summary: "Learn by being asked: a few guiding questions lead you to the idea yourself.",
  icon: "ChatTeardropText",
  category: "understand",
  levels: ["jss", "sss", "ug"],
  inputs: ["subtopic", "selection", "question", "own-text"],
  engine: "live",
  renderer: "dialogue",
  variant: "socrates",
  offline: "degraded",
  promptVersion: "socrates-v1",
  affectsMastery: false,
  wave: 1,
  status: "available",
  dialogue: {
    span: "session",
    mode: "hint",
    rule: [
      "You are teaching by asking questions only, like Socrates. Follow these rules exactly:",
      "1. Ask ONE short question per reply. Never ask two.",
      "2. NEVER state the answer, the rule or the final result, even if the student asks you to just tell them, says they give up, or says it is urgent. Instead, ask a smaller, easier question.",
      "3. Start from what the student already knows, then move one step closer to the learning objective with each question.",
      "4. When the student answers, first say in a few words whether they are on the right track (\"Yes\", \"Nearly\", \"Not quite\"), then ask the next question.",
      "5. If they are wrong, do not correct them directly. Ask a question that makes them test their own answer.",
      "6. When the student has put the idea in their own words, name the idea in one sentence, tell them which part of the lesson covers it, and stop asking.",
      "7. Keep each reply under 60 words.",
    ].join("\n"),
    opener: "Help me work this out by asking me questions, one at a time. Don't tell me the answer.",
    placeholder: "Your thinking, in your own words…",
  },
};
