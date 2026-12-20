import type { SkillCategory, SkillDefinition, SkillLevel } from "../types";
import { analogy } from "./analogy";
import { cheatSheet } from "./cheat-sheet";
import { checkWork } from "./check-work";
import { confuseMe } from "./confuse-me";
import { emergencyRevision } from "./emergency-revision";
import { examiner } from "./examiner";
import { handwritten } from "./handwritten";
import { hint } from "./hint";
import { mnemonics } from "./mnemonics";
import { naijaMode } from "./naija-mode";
import { questionPredictor } from "./question-predictor";
import { socrates } from "./socrates";
import { stickyNotes } from "./sticky-notes";
import { visualise } from "./visualise";

/** Every skill, in the order the library shows them within a category. Wave 1 for now (plan §8). */
export const SKILLS: readonly SkillDefinition[] = [
  handwritten,
  stickyNotes,
  cheatSheet,
  mnemonics,
  visualise,
  socrates,
  analogy,
  naijaMode,
  confuseMe,
  hint,
  checkWork,
  questionPredictor,
  emergencyRevision,
  examiner,
];

export const SKILL_CATEGORIES: ReadonlyArray<{ id: SkillCategory; name: string; lead: string }> = [
  { id: "revise", name: "Remember it", lead: "Notes and cards that make a lesson stick." },
  { id: "understand", name: "Understand it", lead: "New ways in when the first explanation did not land." },
  { id: "visual", name: "See it", lead: "Pictures of how the ideas connect." },
  { id: "exam", name: "Exam ready", lead: "Spend your time where the marks are." },
  { id: "maths-science", name: "Working it out", lead: "Help with the steps, never the whole answer." },
  { id: "university", name: "University", lead: "Tools for lectures, reading and research." },
];

export function getSkill(id: string): SkillDefinition | null {
  return SKILLS.find((skill) => skill.id === id) ?? null;
}

/** Resolves a typed command or alias ("/sticky") to its skill. */
export function findSkillByCommand(command: string): SkillDefinition | null {
  const typed = command.trim().toLowerCase();
  return SKILLS.find((skill) => skill.command === typed || skill.aliases.includes(typed)) ?? null;
}

export function skillsForLevel(level: SkillLevel): SkillDefinition[] {
  return SKILLS.filter((skill) => skill.levels.includes(level));
}

/** Skills a student can open on a lesson today. */
export function lessonSkills(level: SkillLevel): SkillDefinition[] {
  return skillsForLevel(level).filter((skill) => skill.status === "available" && skill.inputs.includes("subtopic"));
}
