import type { SkillDefinition } from "../types";

const NIGERIA =
  "Pick something a Nigerian student meets in daily life (a market, a bus, a kitchen, football, a phone, a farm). Do not use snow, baseball or other things they rarely see.";
const ANYWHERE =
  "Pick something a student in any country meets in daily life (a kitchen, a bus, a phone, a shop, football, a playlist). Do not lean on one country's weather, food or sports.";

const rule = (daily: string) =>
  [
    "Explain the idea with ONE analogy. Follow these rules exactly:",
    `1. ${daily}`,
    "2. Write it in three short parts with these bold labels: **Think of it like this**, **How they match**, **Where it stops working**.",
    "3. In \"How they match\", pair each part of the analogy with the real idea, using the lesson's own words.",
    "4. \"Where it stops working\" must name one real way the analogy is wrong, so the student does not take it too far.",
    "5. Stay consistent with the lesson content. Keep it under 140 words.",
  ].join("\n");

/**
 * One reply: the idea compared with something from everyday Nigerian life, then
 * where the comparison stops working. Live for now; prepared analogies per
 * subtopic arrive with the content pilot (plan §6.2), and the engine becomes
 * "hybrid" and offline "prepared-only" then.
 */
export const analogy: SkillDefinition = {
  id: "analogy",
  command: "/analogy",
  aliases: ["/likewhat"],
  name: "Explain with an analogy",
  summary: "The idea compared with something you already know, then where the comparison stops working.",
  icon: "ArrowsLeftRight",
  category: "understand",
  levels: ["jss", "sss", "ug"],
  inputs: ["subtopic", "selection"],
  engine: "live",
  renderer: "dialogue",
  variant: "analogy",
  offline: "online-only",
  promptVersion: "analogy-v1",
  affectsMastery: false,
  wave: 1,
  status: "available",
  dialogue: {
    span: "once",
    mode: "explain",
    rule: rule(NIGERIA),
    igcseRule: rule(ANYWHERE),
    opener: "Explain this with an analogy from everyday life.",
    placeholder: "Which idea should I compare?",
  },
};
