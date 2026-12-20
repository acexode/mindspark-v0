import type { SkillDefinition } from "../types";

/** The theory marking flow, extended to any short or long answer with a marking guide. */
export const examiner: SkillDefinition = {
  id: "examiner",
  command: "/examiner",
  aliases: ["/markme"],
  name: "Mark my answer",
  summary: "Write a theory answer and see it marked point by point against the marking guide.",
  icon: "Stamp",
  category: "exam",
  levels: ["sss", "ug"],
  inputs: ["question", "own-text"],
  engine: "hybrid",
  renderer: "quiz",
  variant: "examiner",
  offline: "degraded",
  affectsMastery: false,
  wave: 1,
  status: "planned",
};
