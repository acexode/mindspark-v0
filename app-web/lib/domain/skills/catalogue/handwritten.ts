import type { SkillDefinition } from "../types";

/** A lesson as a top student's notes on paper. Plan §5.1. */
export const handwritten: SkillDefinition = {
  id: "handwritten",
  command: "/handwritten",
  aliases: ["/notes", "/handwrittennotes"],
  name: "Handwritten notes",
  summary: "The lesson as a top student's notes: headings, highlighted key terms, boxed formulas and margin reminders.",
  icon: "PenNib",
  category: "revise",
  levels: ["jss", "sss", "ug"],
  inputs: ["subtopic", "selection", "material"],
  engine: "hybrid",
  renderer: "notes",
  variant: "handwritten",
  offline: "prepared-only",
  affectsMastery: false,
  wave: 1,
  status: "available",
};
