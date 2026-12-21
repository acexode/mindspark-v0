import type { SkillDefinition } from "../types";

/** A shortcut into the existing "Check my work" tutor mode. */
export const checkWork: SkillDefinition = {
  id: "check-work",
  command: "/checkwork",
  aliases: ["/check", "/check-work"],
  name: "Check my work",
  summary: "Paste your working and find the first step that went wrong.",
  icon: "CheckSquareOffset",
  category: "maths-science",
  levels: ["jss", "sss", "ug"],
  inputs: ["question", "own-text"],
  engine: "live",
  renderer: "dialogue",
  variant: "check-work",
  offline: "degraded",
  promptVersion: "check-work-v1",
  affectsMastery: false,
  wave: 1,
  status: "available",
  dialogue: {
    span: "once",
    mode: "check-my-thinking",
    opener: "Check my working and tell me the first step that goes wrong.",
    placeholder: "Paste or type your working, one step per line…",
  },
};
