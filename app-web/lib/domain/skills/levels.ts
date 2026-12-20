import type { SkillLevel } from "./types";

/** Which skill audience a student belongs to: JSS, senior secondary, or university. */
export function skillLevelFor(profile: { educationLevel: "secondary" | "undergraduate"; classLevel: string }): SkillLevel {
  if (profile.educationLevel === "undergraduate") return "ug";
  return profile.classLevel.startsWith("JSS") ? "jss" : "sss";
}

const INPUT_NEEDS: Record<string, string> = {
  subtopic: "a lesson",
  selection: "a highlighted passage",
  material: "your uploaded notes",
  question: "a question",
  "own-text": "your own writing",
  records: "your progress",
};

/** "Works on a lesson, a highlighted passage or your uploaded notes." */
export function describeInputs(inputs: readonly string[]): string {
  const parts = inputs.map((input) => INPUT_NEEDS[input]).filter((part): part is string => Boolean(part));
  if (parts.length === 0) return "";
  if (parts.length === 1) return `Works on ${parts[0]}`;
  return `Works on ${parts.slice(0, -1).join(", ")} or ${parts[parts.length - 1]}`;
}

const OFFLINE_LABELS: Record<string, string> = {
  full: "Works offline",
  "prepared-only": "Offline for prepared lessons",
  degraded: "Simpler offline",
  "online-only": "Needs internet",
};

export function describeOffline(offline: string): string {
  return OFFLINE_LABELS[offline] ?? "";
}
