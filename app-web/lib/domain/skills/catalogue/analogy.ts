import type { SkillDefinition } from "../types";

export const analogy: SkillDefinition = {
  id: "analogy",
  command: "/analogy",
  aliases: ["/likewhat"],
  name: "Explain with an analogy",
  summary: "The idea compared with something you already know, then where the comparison stops working.",
  icon: "ArrowsLeftRight",
  category: "understand",
  levels: ["jss", "sss", "ug"],
  inputs: ["subtopic", "selection"],
  engine: "hybrid",
  renderer: "dialogue",
  variant: "analogy",
  offline: "prepared-only",
  promptVersion: "analogy-v1",
  affectsMastery: false,
  wave: 1,
  status: "planned",
};
