import type { SkillDefinition } from "../types";

/** The notes renderer's clean, dense variant. Revision cards already cover whole topics. */
export const cheatSheet: SkillDefinition = {
  id: "cheat-sheet",
  command: "/cheatsheet",
  aliases: ["/cheat"],
  name: "Cheat sheet",
  summary: "Everything in a lesson that you must remember, on one tidy, printable page.",
  icon: "Scroll",
  category: "revise",
  levels: ["jss", "sss", "ug"],
  inputs: ["subtopic", "selection", "material"],
  engine: "hybrid",
  renderer: "notes",
  variant: "cheatsheet",
  offline: "prepared-only",
  affectsMastery: false,
  wave: 1,
  status: "planned",
};
