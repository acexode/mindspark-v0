import type { SkillDefinition } from "../types";

export const mnemonics: SkillDefinition = {
  id: "mnemonics",
  command: "/mnemonics",
  aliases: ["/mnemonic", "/memorytricks"],
  name: "Memory tricks",
  summary: "Short rhymes, phrases and first-letter tricks for the lists and rules you keep forgetting.",
  icon: "Brain",
  category: "revise",
  levels: ["jss", "sss", "ug"],
  inputs: ["subtopic", "selection"],
  engine: "hybrid",
  renderer: "cards",
  variant: "mnemonic",
  offline: "prepared-only",
  affectsMastery: false,
  wave: 1,
  status: "planned",
};
