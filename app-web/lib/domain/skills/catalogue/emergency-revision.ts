import type { SkillDefinition } from "../types";

/** A timed session built from mastery, the mistakes notebook and syllabus weights. */
export const emergencyRevision: SkillDefinition = {
  id: "emergency-revision",
  command: "/emergencyrevision",
  aliases: ["/lastminute", "/cram"],
  name: "Emergency revision",
  summary: "Exam soon? Tell us how much time you have and get a focused session on what matters most.",
  icon: "Timer",
  category: "exam",
  levels: ["jss", "sss", "ug"],
  inputs: ["records"],
  engine: "deterministic",
  renderer: "session",
  offline: "full",
  affectsMastery: false,
  wave: 1,
  status: "planned",
};
