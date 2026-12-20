import type { SkillDefinition } from "../types";

/** The tutor only asks, affirms and redirects; it never states the answer. Plan §5.5. */
export const socrates: SkillDefinition = {
  id: "socrates",
  command: "/socrates",
  aliases: ["/askme"],
  name: "Ask me, don't tell me",
  summary: "Learn by being asked: a few guiding questions lead you to the idea yourself.",
  icon: "ChatTeardropText",
  category: "understand",
  levels: ["jss", "sss", "ug"],
  inputs: ["subtopic", "question", "own-text"],
  engine: "live",
  renderer: "dialogue",
  variant: "socrates",
  offline: "degraded",
  promptVersion: "socrates-v1",
  affectsMastery: false,
  wave: 1,
  status: "planned",
};
