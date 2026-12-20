import type { SkillDefinition } from "../types";

/** A plausible wrong explanation from the misconception catalogue; the student finds the flaw. */
export const confuseMe: SkillDefinition = {
  id: "confuse-me",
  command: "/confuseme",
  aliases: ["/spottheflaw"],
  name: "Spot the flaw",
  summary: "Read a convincing but wrong explanation and find exactly where it goes wrong.",
  icon: "Detective",
  category: "understand",
  levels: ["jss", "sss", "ug"],
  inputs: ["subtopic"],
  engine: "hybrid",
  renderer: "dialogue",
  variant: "confuse-me",
  offline: "full",
  affectsMastery: false,
  wave: 1,
  status: "planned",
};
