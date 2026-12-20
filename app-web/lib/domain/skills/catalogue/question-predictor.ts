import type { SkillDefinition } from "../types";

/** Ranks syllabus lines by past-paper frequency and the student's own gaps. Never says a question "will" appear. Plan §5.4. */
export const questionPredictor: SkillDefinition = {
  id: "question-predictor",
  command: "/questionpredictor",
  aliases: ["/predict", "/likelytopics"],
  name: "Likely topics",
  summary: "Which topics come up most in past papers, and which of those are worth the most marks for you.",
  icon: "ChartLineUp",
  category: "exam",
  levels: ["sss"],
  inputs: ["records"],
  engine: "deterministic",
  renderer: "forecast",
  offline: "full",
  affectsMastery: false,
  wave: 1,
  status: "planned",
};
