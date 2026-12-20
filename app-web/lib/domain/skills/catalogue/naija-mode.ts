import type { SkillDefinition } from "../types";

/** English with Nigerian examples first; Pidgin and other languages only after a fluent reviewer. Plan §10.4. */
export const naijaMode: SkillDefinition = {
  id: "naija-mode",
  command: "/naijamode",
  aliases: ["/naija"],
  name: "Naija examples",
  summary: "The same idea explained with examples from everyday Nigerian life: markets, danfo fares, football and farming.",
  icon: "MapPin",
  category: "understand",
  levels: ["jss", "sss", "ug"],
  inputs: ["subtopic", "selection"],
  engine: "hybrid",
  renderer: "dialogue",
  variant: "naija",
  offline: "prepared-only",
  promptVersion: "naija-v1",
  affectsMastery: false,
  wave: 1,
  status: "planned",
};
