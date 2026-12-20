import type { SkillDefinition } from "../types";

/** A board of short coloured notes, one idea each. Plan §5.2. */
export const stickyNotes: SkillDefinition = {
  id: "sticky-notes",
  command: "/make-sticky-notes",
  aliases: ["/sticky", "/stickynotes"],
  name: "Sticky notes",
  summary: "Six to twelve bite-sized notes, one idea each: definitions, formulas, facts and one thing to watch out for.",
  icon: "Note",
  category: "revise",
  levels: ["jss", "sss", "ug"],
  inputs: ["subtopic", "selection", "material", "own-text"],
  engine: "hybrid",
  renderer: "cards",
  variant: "sticky",
  offline: "prepared-only",
  affectsMastery: false,
  wave: 1,
  status: "available",
};
