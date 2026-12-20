import type { SkillDefinition } from "../types";

/** A shortcut into the existing "Check my work" tutor mode. */
export const checkWork: SkillDefinition = {
  id: "check-work",
  command: "/checkwork",
  aliases: ["/check"],
  name: "Check my work",
  summary: "Paste your working and find the first step that went wrong.",
  icon: "CheckSquareOffset",
  category: "maths-science",
  levels: ["jss", "sss", "ug"],
  inputs: ["question", "own-text"],
  engine: "hybrid",
  renderer: "dialogue",
  variant: "check-work",
  offline: "degraded",
  affectsMastery: false,
  wave: 1,
  status: "planned",
};
