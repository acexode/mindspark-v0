import type { SkillDefinition } from "../types";

/** The existing Hint tutor mode, as a skill: one nudge at a time, never the whole answer. */
export const hint: SkillDefinition = {
  id: "hint",
  command: "/hint",
  aliases: ["/nudge"],
  name: "Progressive hint",
  summary: "A small nudge, then a stronger one, then the next step. Never the whole answer.",
  icon: "Lightbulb",
  category: "maths-science",
  levels: ["jss", "sss", "ug"],
  inputs: ["question", "own-text"],
  engine: "live",
  renderer: "dialogue",
  variant: "hint",
  offline: "degraded",
  promptVersion: "hint-v1",
  affectsMastery: false,
  wave: 1,
  status: "available",
  dialogue: {
    span: "session",
    mode: "hint",
    opener: "Give me a small hint to get started, not the answer.",
    placeholder: "What are you stuck on?",
  },
};
