import type { SkillDefinition } from "../types";

/** The existing Hint tutor mode, made progressive: three levels, each a little stronger. */
export const hint: SkillDefinition = {
  id: "hint",
  command: "/hint",
  aliases: ["/nudge"],
  name: "Progressive hint",
  summary: "A small nudge, then a stronger one, then the next step. Never the whole answer.",
  icon: "Lightbulb",
  category: "maths-science",
  levels: ["jss", "sss", "ug"],
  inputs: ["question"],
  engine: "hybrid",
  renderer: "dialogue",
  variant: "hint",
  offline: "degraded",
  promptVersion: "hint-v1",
  affectsMastery: false,
  wave: 1,
  status: "planned",
};
