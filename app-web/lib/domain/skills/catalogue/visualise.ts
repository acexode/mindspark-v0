import type { SkillDefinition } from "../types";

/** Picks the right picture for the idea: mind map, flowchart, cycle, timeline or comparison. Plan §5.3. */
export const visualise: SkillDefinition = {
  id: "visualise",
  command: "/visualiselearning",
  aliases: ["/visualise", "/visualize", "/mindmap", "/flowchart"],
  name: "Visualise this",
  summary: "Turns a lesson into the picture that fits it: a mind map, a flowchart, a cycle or a side-by-side comparison.",
  icon: "TreeStructure",
  category: "visual",
  levels: ["jss", "sss", "ug"],
  inputs: ["subtopic", "selection", "material"],
  engine: "hybrid",
  renderer: "diagram",
  offline: "prepared-only",
  affectsMastery: false,
  wave: 1,
  status: "planned",
};
