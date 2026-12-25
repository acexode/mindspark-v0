import type { Curriculum } from "@/lib/domain/student/curriculum";
import { getSkill } from "./catalogue";
import { socraticFallbackTurn, socraticPlan } from "./socratic-plan";
import type { DialogueSpec, SkillDefinition } from "./types";

/**
 * Dialogue skills on the tutor (plan §4.4). The server resolves a skill id from
 * the request into this shape; the client never sends rule text.
 */
export interface TutorSkill {
  id: string;
  promptVersion: string;
  rule?: string;
  opener: string;
}

/** A dialogue skill that can run in the tutor today, or null. */
export function dialogueSkill(id: string | undefined): (SkillDefinition & { dialogue: DialogueSpec }) | null {
  const skill = id ? getSkill(id) : null;
  if (!skill || skill.status !== "available" || skill.renderer !== "dialogue" || !skill.dialogue) return null;
  return skill as SkillDefinition & { dialogue: DialogueSpec };
}

export function toTutorSkill(skill: SkillDefinition & { dialogue: DialogueSpec }, curriculum?: Curriculum): TutorSkill {
  const rule = curriculum === "igcse" ? (skill.dialogue.igcseRule ?? skill.dialogue.rule) : skill.dialogue.rule;
  return { id: skill.id, promptVersion: skill.promptVersion ?? skill.id, rule, opener: skill.dialogue.opener };
}

/**
 * What a skill does with no model. "plan": Socrates asks from the objectives.
 * "needs-model": the skill cannot work honestly without one, so the page shows
 * an offline state instead of a fake reply. null: the tutor's usual fallback.
 */
export type SkillOfflineState = "plan" | "needs-model";

export interface SkillFallback {
  state: SkillOfflineState;
  response: string;
}

interface FallbackContext {
  skill?: TutorSkill;
  subtopicName?: string;
  topicName?: string;
  subjectName: string;
  objectives: readonly string[];
  /** Tutor replies so far in this skill; only orders the offline plan, so the client may supply it. */
  skillTurn?: number;
  history?: ReadonlyArray<{ role: "student" | "tutor" }>;
  selection?: unknown;
}

export function skillFallback(context: FallbackContext): SkillFallback | null {
  if (!context.skill) return null;
  if (context.skill.id === "socrates") {
    const plan = socraticPlan({
      focus: context.subtopicName ?? context.topicName ?? context.subjectName,
      objectives: context.objectives,
      fromSelection: Boolean(context.selection),
    });
    const asked = context.skillTurn ?? (context.history ?? []).filter((turn) => turn.role === "tutor").length;
    return { state: "plan", response: socraticFallbackTurn(plan, asked) };
  }
  if (context.skill.id === "analogy") {
    return {
      state: "needs-model",
      response: "Analogies are written by the tutor's model, and no model is reachable right now.",
    };
  }
  return null;
}
